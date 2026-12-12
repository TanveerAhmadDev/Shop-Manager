import { db, getShop } from "@/database/database";
import { API_URL, getToken } from "@/services/auth";
import * as Crypto from "expo-crypto";

type CloudSupplier = {
  id: string;
  supplier_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type ApiResponse = {
  success: boolean;
  message?: string;
  data: CloudSupplier[];
  pagination: {
    totalPages: number;
  };
};

export async function downloadSuppliers() {
  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  let page = 1;
  const limit = 100;

  let downloaded = 0;
  let skipped = 0;

  while (true) {
    const response = await fetch(
      `${API_URL}/suppliers?page=${page}&limit=${limit}`,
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
      throw new Error(result.message || "Failed to download suppliers.");
    }

    db.withTransactionSync(() => {
      for (const supplier of result.data) {
        // Find the supplier using its cloud ID.
        // The second condition supports older records where
        // the local ID was originally the cloud ID.
        const localSupplier = db.getFirstSync<{
          id: string;
          cloud_id: string | null;
          sync_status: string;
        }>(
          `SELECT id, cloud_id, sync_status
           FROM suppliers
           WHERE shop_id = ?
             AND (
               cloud_id = ?
               OR (cloud_id IS NULL AND id = ?)
             )
           LIMIT 1;`,
          [shop.id, supplier.id, supplier.id],
        );

        // No matching local supplier: insert a new one.
        if (!localSupplier) {
          db.runSync(
            `INSERT INTO suppliers (
              id,
              shop_id,
              cloud_id,
              supplier_name,
              phone,
              email,
              address,
              notes,
              created_at,
              updated_at,
              sync_status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced');`,
            [
              Crypto.randomUUID(),
              shop.id,
              supplier.id,
              supplier.supplier_name,
              supplier.phone,
              supplier.email,
              supplier.address,
              supplier.notes,
              supplier.created_at,
              supplier.updated_at,
            ],
          );

          downloaded++;
          continue;
        }

        // Check the queue using the LOCAL supplier ID,
        // not the cloud supplier ID.
        const pendingChange = db.getFirstSync<{ id: string }>(
          `SELECT id
           FROM sync_queue
           WHERE entity_type = 'suppliers'
             AND entity_id = ?
           LIMIT 1;`,
          [localSupplier.id],
        );

        // Never overwrite local changes that have not synced.
        if (pendingChange || localSupplier.sync_status === "pending") {
          skipped++;
          continue;
        }

        // Preserve the local ID and update only cloud data.
        db.runSync(
          `UPDATE suppliers
           SET
             cloud_id = ?,
             supplier_name = ?,
             phone = ?,
             email = ?,
             address = ?,
             notes = ?,
             created_at = ?,
             updated_at = ?,
             sync_status = 'synced'
           WHERE id = ?
             AND shop_id = ?
             AND sync_status != 'pending'
             AND NOT EXISTS (
               SELECT 1
               FROM sync_queue
               WHERE entity_type = 'suppliers'
                 AND entity_id = suppliers.id
             );`,
          [
            supplier.id,
            supplier.supplier_name,
            supplier.phone,
            supplier.email,
            supplier.address,
            supplier.notes,
            supplier.created_at,
            supplier.updated_at,
            localSupplier.id,
            shop.id,
          ],
        );

        downloaded++;
      }
    });

    if (page >= result.pagination.totalPages) {
      break;
    }

    page++;
  }

  return {
    success: true,
    downloaded,
    skipped,
    message: `${downloaded} suppliers downloaded or updated, ${skipped} pending local changes skipped.`,
  };
}
