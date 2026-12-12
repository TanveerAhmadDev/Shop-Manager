import { db, getShop } from "@/database/database";
import { type Product } from "@/database/product-database";
import { getCloudProducts } from "@/services/auth";

export async function downloadProducts() {
  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  let page = 1;
  const limit = 100;

  let downloaded = 0;
  let skipped = 0;

  while (true) {
    const response = await getCloudProducts(page, limit);

    console.log("Cloud products response:", response);
    console.log("Cloud products count:", response.data?.length);
    console.log("Cloud pagination:", response.pagination);

    for (const cloudProduct of response.data) {
      // Check whether this product has pending local changes.
      const pendingChange = db.getFirstSync<{ id: string }>(
        `SELECT id
          FROM sync_queue
          WHERE entity_type = 'products'
            AND entity_id = ?;`,
        [cloudProduct.id],
      );

      if (pendingChange) {
        skipped++;
        continue;
      }

      const existingProduct = db.getFirstSync<Product>(
        `SELECT *
          FROM products
          WHERE id = ? AND shop_id = ?;`,
        [cloudProduct.id, shop.id],
      );

      db.runSync(
        `INSERT INTO products (
            id,
            shop_id,
            category_id,
            product_name,
            description,
            brand,
            material,
            color,
            is_active,
            created_at,
            updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id)
          DO UPDATE SET
            category_id = excluded.category_id,
            product_name = excluded.product_name,
            description = excluded.description,
            brand = excluded.brand,
            material = excluded.material,
            color = excluded.color,
            is_active = excluded.is_active,
            updated_at = excluded.updated_at
          WHERE products.shop_id = excluded.shop_id;`,
        [
          cloudProduct.id,
          shop.id,
          cloudProduct.category_id,
          cloudProduct.product_name,
          cloudProduct.description,
          cloudProduct.brand,
          cloudProduct.material,
          cloudProduct.color,
          cloudProduct.is_active ? 1 : 0,
          cloudProduct.created_at,
          cloudProduct.updated_at,
        ],
      );

      if (!existingProduct) {
        downloaded++;
      } else {
        downloaded++;
      }
    }

    if (page >= response.pagination.totalPages) {
      break;
    }

    page++;
  }

  return {
    success: true,
    downloaded,
    skipped,
    message: `${downloaded} products downloaded, ${skipped} local pending changes skipped.`,
  };
}
