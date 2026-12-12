import { db, getShop } from "@/database/database";
import { API_URL, getToken } from "@/services/auth";

type PendingSupplier = {
  id: string;
  entity_id: string;
  attempts: number;
};

type LocalSupplier = {
  id: string;
  shop_id: number;
  cloud_id: string | null;
  supplier_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  sync_status: string;
};

type CloudSupplierResponse = {
  success: boolean;
  message: string;
  data: {
    id: string;
    supplier_name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
    notes: string | null;
    created_at: string;
    updated_at: string;
  };
};

export async function syncSuppliers() {
  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const pendingSuppliers = db.getAllSync<PendingSupplier>(
    `SELECT id, entity_id, attempts
     FROM sync_queue
     WHERE entity_type = 'suppliers'
       AND operation = 'upsert'
     ORDER BY created_at ASC;`,
  );

  let synced = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const item of pendingSuppliers) {
    try {
      const supplier = db.getFirstSync<LocalSupplier>(
        `SELECT *
         FROM suppliers
         WHERE id = ?
           AND shop_id = ?;`,
        [item.entity_id, shop.id],
      );

      // Remove a stale queue entry if its supplier no longer exists.
      if (!supplier) {
        db.runSync(
          `DELETE FROM sync_queue
           WHERE id = ?
             AND entity_type = 'suppliers';`,
          [item.id],
        );

        continue;
      }

      const requestBody = {
        supplier_name: supplier.supplier_name,
        phone: supplier.phone,
        email: supplier.email,
        address: supplier.address,
        notes: supplier.notes,
      };

      // Existing supplier: update using its backend ID.
      // New supplier: create it using its local UUID.
      const isUpdate = Boolean(supplier.cloud_id);

      const url = isUpdate
        ? `${API_URL}/suppliers/${supplier.cloud_id}`
        : `${API_URL}/suppliers`;

      const response = await fetch(url, {
        method: isUpdate ? "PATCH" : "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "x-client-type": "mobile",
        },
        body: JSON.stringify(
          isUpdate
            ? requestBody
            : {
                id: supplier.id,
                ...requestBody,
              },
        ),
      });

      const result: CloudSupplierResponse = await response.json();

      if (!response.ok || !result.success || !result.data?.id) {
        throw new Error(result.message || "Could not synchronize supplier.");
      }

      // Read the supplier again in case it was edited during the request.
      const currentSupplier = db.getFirstSync<LocalSupplier>(
        `SELECT *
         FROM suppliers
         WHERE id = ?
           AND shop_id = ?;`,
        [supplier.id, shop.id],
      );

      if (!currentSupplier) {
        continue;
      }

      const supplierUnchanged =
        currentSupplier.supplier_name === supplier.supplier_name &&
        currentSupplier.phone === supplier.phone &&
        currentSupplier.email === supplier.email &&
        currentSupplier.address === supplier.address &&
        currentSupplier.notes === supplier.notes;

      db.withTransactionSync(() => {
        // Save the backend ID without changing the local UUID.
        db.runSync(
          `UPDATE suppliers
           SET cloud_id = ?
           WHERE id = ?
             AND shop_id = ?;`,
          [result.data.id, supplier.id, shop.id],
        );

        // Only clear pending status if no newer local edits exist.
        if (supplierUnchanged) {
          db.runSync(
            `UPDATE suppliers
             SET sync_status = 'synced'
             WHERE id = ?
               AND shop_id = ?;`,
            [supplier.id, shop.id],
          );

          db.runSync(
            `DELETE FROM sync_queue
             WHERE id = ?
               AND entity_type = 'suppliers'
               AND entity_id = ?;`,
            [item.id, supplier.id],
          );
        }
      });

      if (supplierUnchanged) {
        synced++;
      }
    } catch (error) {
      failed++;

      const errorMessage =
        error instanceof Error ? error.message : "Unknown sync error.";

      errors.push(`${item.entity_id}: ${errorMessage}`);

      db.runSync(
        `UPDATE sync_queue
         SET attempts = attempts + 1,
             last_error = ?
         WHERE id = ?;`,
        [errorMessage, item.id],
      );

      console.error(`Supplier sync failed (${item.entity_id}):`, errorMessage);
    }
  }

  return {
    success: failed === 0,
    synced,
    failed,
    errors,
    message:
      failed === 0
        ? `${synced} supplier(s) synchronized successfully.`
        : `${synced} supplier(s) synchronized, ${failed} failed.`,
  };
}
