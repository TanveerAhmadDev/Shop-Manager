import * as Crypto from "expo-crypto";
import { db, getShop } from "@/database/database";
import { API_URL, getToken } from "@/services/auth";

type CloudCustomer = {
  id: string;
  customer_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  created_at: string;
  updated_at?: string;
};

type ApiResponse = {
  success: boolean;
  message?: string;
  data: CloudCustomer[];
  pagination?: {
    total_pages?: number;
    totalPages?: number;
  };
};

export async function downloadCustomers() {
  const shop = getShop();

  console.log("CUSTOMER DOWNLOAD SHOP:", {
    id: shop?.id,
    cloud_id: shop?.cloud_id,
  });

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  let page = 1;
  let totalPages = 1;
  let downloaded = 0;
  let skipped = 0;

  do {
    const response = await fetch(
      `${API_URL}/customers?page=${page}&limit=100`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "x-client-type": "mobile",
        },
      },
    );

    const result = (await response.json()) as ApiResponse;

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Failed to download customers.");
    }

    totalPages =
      result.pagination?.totalPages ?? result.pagination?.total_pages ?? 1;

    db.withTransactionSync(() => {
      for (const customer of result.data) {
        // Find this cloud customer under the active local shop.
        let localCustomer = db.getFirstSync<{
          id: string;
          sync_status: string;
        }>(
          `SELECT id, sync_status
           FROM customers
           WHERE shop_id = ?
             AND cloud_id = ?
           LIMIT 1;`,
          [shop.id, customer.id],
        );

        // Support older records that used the cloud ID as their local ID
        // before the cloud_id column was populated.
        if (!localCustomer) {
          localCustomer = db.getFirstSync<{
            id: string;
            sync_status: string;
          }>(
            `SELECT id, sync_status
             FROM customers
             WHERE shop_id = ?
               AND id = ?
             LIMIT 1;`,
            [shop.id, customer.id],
          );

          if (localCustomer) {
            db.runSync(
              `UPDATE customers
               SET cloud_id = ?
               WHERE id = ?
                 AND shop_id = ?
                 AND cloud_id IS NULL;`,
              [customer.id, localCustomer.id, shop.id],
            );
          }
        }

        // Never overwrite a customer with pending local changes.
        if (localCustomer) {
          const pendingChange = db.getFirstSync<{ id: string }>(
            `SELECT id
             FROM sync_queue
             WHERE entity_type = 'customers'
               AND entity_id = ?
             LIMIT 1;`,
            [localCustomer.id],
          );

          if (pendingChange || localCustomer.sync_status === "pending") {
            skipped++;
            continue;
          }

          const updateResult = db.runSync(
            `UPDATE customers
             SET cloud_id = ?,
                 name = ?,
                 phone = ?,
                 email = ?,
                 address = ?,
                 updated_at = ?,
                 sync_status = 'synced'
             WHERE id = ?
               AND shop_id = ?
               AND sync_status != 'pending'
               AND NOT EXISTS (
                 SELECT 1
                 FROM sync_queue
                 WHERE entity_type = 'customers'
                   AND entity_id = customers.id
               );`,
            [
              customer.id,
              customer.customer_name,
              customer.phone,
              customer.email,
              customer.address,
              customer.updated_at ?? customer.created_at,
              localCustomer.id,
              shop.id,
            ],
          );

          if (updateResult.changes > 0) {
            downloaded++;
          } else {
            skipped++;
          }

          continue;
        }

        // No local record for this shop.
        // Generate a new local ID instead of reusing the cloud ID.
        const localId = Crypto.randomUUID();

        db.runSync(
          `INSERT INTO customers (
            id,
            shop_id,
            cloud_id,
            name,
            phone,
            email,
            address,
            created_at,
            updated_at,
            sync_status
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced');`,
          [
            localId,
            shop.id,
            customer.id,
            customer.customer_name,
            customer.phone,
            customer.email,
            customer.address,
            customer.created_at,
            customer.updated_at ?? customer.created_at,
          ],
        );

        downloaded++;
      }
    });

    page++;
  } while (page <= totalPages);

  const localCustomers = db.getAllSync<{
    id: string;
    shop_id: number;
    cloud_id: string | null;
    name: string;
    sync_status: string;
  }>(
    `SELECT id, shop_id, cloud_id, name, sync_status
   FROM customers
   ORDER BY name;`,
  );

  console.log("CUSTOMER DOWNLOAD RESULT:", {
    downloaded,
    skipped,
    totalPages,
  });

  console.log("LOCAL CUSTOMERS AFTER DOWNLOAD:", localCustomers);

  return {
    success: true,
    downloaded,
    skipped,
    message: `${downloaded} customers downloaded, ${skipped} pending local changes skipped.`,
  };
}
