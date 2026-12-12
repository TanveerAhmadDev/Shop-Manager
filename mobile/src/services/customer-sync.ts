import { db, getShop } from "@/database/database";
import { API_URL, getToken } from "@/services/auth";

// Customer waiting for synchronization
type PendingCustomer = {
  id: string;
  entity_type: string;
  entity_id: string;
  operation: string;
  created_at: string;
  attempts: number;
  last_error: string | null;
};

// Local customer including cloud ID
type LocalCustomer = {
  id: string;
  shop_id: number;
  cloud_id: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  sync_status: string;
};

// Backend customer response
type CloudCustomerResponse = {
  success: boolean;
  message: string;
  data: {
    id: string;
    customer_name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
  };
};

// Synchronize pending customers with PostgreSQL
export async function syncCustomers() {
  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const pendingCustomers = db.getAllSync<PendingCustomer>(
    `SELECT *
     FROM sync_queue
     WHERE entity_type = 'customers'
       AND operation = 'upsert'
     ORDER BY created_at ASC;`,
  );

  let synced = 0;
  let failed = 0;

  for (const item of pendingCustomers) {
    try {
      const customer = db.getFirstSync<LocalCustomer>(
        `SELECT *
         FROM customers
         WHERE id = ?
           AND shop_id = ?;`,
        [item.entity_id, shop.id],
      );

      // Remove stale queue entries without a local customer
      if (!customer) {
        db.runSync(
          `DELETE FROM sync_queue
           WHERE entity_type = 'customers'
             AND entity_id = ?;`,
          [item.entity_id],
        );

        continue;
      }

      const response = await fetch(`${API_URL}/customers`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "x-client-type": "mobile",
        },
        body: JSON.stringify({
          id: customer.id,
          customer_name: customer.name,
          phone: customer.phone,
          email: customer.email,
          address: customer.address,
        }),
      });

      const result: CloudCustomerResponse = await response.json();

      if (!response.ok || !result.success || !result.data?.id) {
        throw new Error(result.message || "Could not synchronize customer.");
      }

      // Check whether the customer was edited during the request
      const currentCustomer = db.getFirstSync<LocalCustomer>(
        `SELECT *
         FROM customers
         WHERE id = ?
           AND shop_id = ?;`,
        [customer.id, shop.id],
      );

      if (!currentCustomer) {
        continue;
      }

      // Always save the cloud ID returned by the backend
      db.runSync(
        `UPDATE customers
         SET cloud_id = ?
         WHERE id = ?
           AND shop_id = ?;`,
        [result.data.id, customer.id, shop.id],
      );

      const customerUnchanged =
        currentCustomer.name === customer.name &&
        currentCustomer.phone === customer.phone &&
        currentCustomer.email === customer.email &&
        currentCustomer.address === customer.address;

      // Only mark synced if no newer local edits exist
      if (customerUnchanged) {
        db.withTransactionSync(() => {
          db.runSync(
            `UPDATE customers
             SET sync_status = 'synced'
             WHERE id = ?
               AND shop_id = ?;`,
            [customer.id, shop.id],
          );

          db.runSync(
            `DELETE FROM sync_queue
             WHERE entity_type = 'customers'
               AND entity_id = ?;`,
            [customer.id],
          );
        });

        synced++;
      }
    } catch (error) {
      failed++;

      const errorMessage =
        error instanceof Error ? error.message : "Unknown sync error.";

      db.runSync(
        `UPDATE sync_queue
         SET attempts = attempts + 1,
             last_error = ?
         WHERE entity_type = 'customers'
           AND entity_id = ?;`,
        [errorMessage, item.entity_id],
      );

      console.error(`Customer sync failed (${item.entity_id}):`, errorMessage);
    }
  }

  return {
    success: failed === 0,
    synced,
    failed,
    message:
      failed === 0
        ? `${synced} customer(s) synchronized successfully.`
        : `${synced} customer(s) synchronized, ${failed} failed.`,
  };
}
