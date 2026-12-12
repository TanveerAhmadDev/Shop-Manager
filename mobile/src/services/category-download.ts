import { db, getShop } from "@/database/database";
import { API_URL, getToken } from "@/services/auth";

type CloudCategory = {
  id: string;
  shop_id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
};

type ApiResponse = {
  success: boolean;
  message?: string;
  data: CloudCategory[];
};

export async function downloadCategories() {
  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const response = await fetch(`${API_URL}/categories`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
  });

  const result = (await response.json()) as ApiResponse;

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Failed to download categories.");
  }

  let downloaded = 0;
  let skipped = 0;

  db.withTransactionSync(() => {
    for (const category of result.data) {
      // Check for pending local changes.
      const pendingChange = db.getFirstSync<{ id: string }>(
        `SELECT id
         FROM sync_queue
         WHERE entity_type = 'categories'
           AND entity_id = ?
         LIMIT 1;`,
        [category.id],
      );

      const localCategory = db.getFirstSync<{
        sync_status: string;
      }>(
        `SELECT sync_status
         FROM categories
         WHERE id = ? AND shop_id = ?
         LIMIT 1;`,
        [category.id, shop.id],
      );

      if (pendingChange || localCategory?.sync_status === "pending") {
        skipped++;
        continue;
      }

      db.runSync(
        `INSERT INTO categories (
          id,
          shop_id,
          name,
          description,
          created_at,
          updated_at,
          sync_status
        )
        VALUES (?, ?, ?, ?, ?, ?, 'synced')

        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          description = excluded.description,
          created_at = excluded.created_at,
          updated_at = excluded.updated_at,
          sync_status = 'synced'

        WHERE categories.sync_status != 'pending'
          AND NOT EXISTS (
            SELECT 1
            FROM sync_queue
            WHERE entity_type = 'categories'
              AND entity_id = excluded.id
          );`,
        [
          category.id,
          shop.id,
          category.name,
          category.description,
          category.created_at,
          category.updated_at,
        ],
      );

      downloaded++;
    }
  });

  return {
    success: true,
    downloaded,
    skipped,
  };
}
