import { db, getShop } from "@/database/database";
import { type Product } from "@/database/product-database";
import { createCloudProduct } from "@/services/auth";

type PendingSyncItem = {
  id: string;
  entity_type: string;
  entity_id: string;
  operation: string;
  created_at: string;
  attempts: number;
  last_error: string | null;
};

export async function syncProducts() {
  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  // Get pending product synchronization records
  const pendingItems = db.getAllSync<PendingSyncItem>(
    `SELECT *
     FROM sync_queue
     WHERE entity_type = 'products'
       AND operation = 'upsert'
     ORDER BY created_at ASC;`,
  );

  let synced = 0;
  let failed = 0;

  for (const item of pendingItems) {
    try {
      // Get product from local SQLite database
      const product = db.getFirstSync<Product>(
        `SELECT *
         FROM products
         WHERE id = ? AND shop_id = ?;`,
        [item.entity_id, shop.id],
      );

      if (!product) {
        continue;
      }

      // Send product to cloud backend
      await createCloudProduct({
        id: product.id,
        category_id: product.category_id,
        product_name: product.product_name,
        description: product.description,
        brand: product.brand,
        material: product.material,
        color: product.color,
        is_active: product.is_active === 1,
      });

      // Check whether the product changed during synchronization
      const currentProduct = db.getFirstSync<Product>(
        `SELECT *
         FROM products
         WHERE id = ? AND shop_id = ?;`,
        [item.entity_id, shop.id],
      );

      if (
        currentProduct &&
        currentProduct.category_id === product.category_id &&
        currentProduct.product_name === product.product_name &&
        currentProduct.description === product.description &&
        currentProduct.brand === product.brand &&
        currentProduct.material === product.material &&
        currentProduct.color === product.color &&
        currentProduct.is_active === product.is_active
      ) {
        // Remove successfully synchronized queue entry
        db.runSync(
          `DELETE FROM sync_queue
           WHERE entity_type = 'products'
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
          : "Product synchronization failed.";

      // Keep failed product in queue for next attempt
      db.runSync(
        `UPDATE sync_queue
         SET attempts = attempts + 1,
             last_error = ?
         WHERE entity_type = 'products'
           AND entity_id = ?;`,
        [errorMessage, item.entity_id],
      );

      console.error(`Product sync failed (${item.entity_id}):`, errorMessage);
    }
  }

  return {
    success: failed === 0,
    synced,
    failed,
    message:
      failed === 0
        ? `${synced} products synchronized successfully.`
        : `${synced} products synchronized, ${failed} failed.`,
  };
}
