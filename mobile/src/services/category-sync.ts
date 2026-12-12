import { db, getShop } from "@/database/database";
import { type Category } from "@/database/product-database";
import { createCloudCategory } from "@/services/auth";

type PendingSyncItem = {
  id: string;
  entity_type: string;
  entity_id: string;
  operation: string;
  created_at: string;
  attempts: number;
  last_error: string | null;
};

export async function syncCategories() {
  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  // Get pending category synchronization records
  const pendingItems = db.getAllSync<PendingSyncItem>(
    `SELECT *
     FROM sync_queue
     WHERE entity_type = 'categories'
       AND operation = 'upsert'
     ORDER BY created_at ASC;`,
  );

  let synced = 0;
  let failed = 0;

  for (const item of pendingItems) {
    try {
      // Get category from local SQLite database
      const category = db.getFirstSync<Category>(
        `SELECT *
         FROM categories
         WHERE id = ? AND shop_id = ?;`,
        [item.entity_id, shop.id],
      );

      if (!category) {
        continue;
      }

      // Send category to cloud backend
      await createCloudCategory({
        id: category.id,
        name: category.name,
        description: category.description,
      });

      // Check whether the category changed during synchronization
      const currentCategory = db.getFirstSync<Category>(
        `SELECT *
         FROM categories
         WHERE id = ? AND shop_id = ?;`,
        [item.entity_id, shop.id],
      );

      if (
        currentCategory &&
        currentCategory.name === category.name &&
        currentCategory.description === category.description
      ) {
        db.runSync(
          `DELETE FROM sync_queue
           WHERE entity_type = 'categories'
             AND entity_id = ?;`,
          [item.entity_id],
        );

        synced++;
      }
    } catch (error) {
      failed++;

      const errorMessage =
        error instanceof Error
          ? error.message
          : "Category synchronization failed.";

      // Keep failed category in queue for the next attempt
      db.runSync(
        `UPDATE sync_queue
         SET attempts = attempts + 1,
             last_error = ?
         WHERE entity_type = 'categories'
           AND entity_id = ?;`,
        [errorMessage, item.entity_id],
      );

      console.error(`Category sync failed (${item.entity_id}):`, errorMessage);
    }
  }

  return {
    success: failed === 0,
    synced,
    failed,
    message:
      failed === 0
        ? `${synced} categories synchronized successfully.`
        : `${synced} categories synchronized, ${failed} failed.`,
  };
}
