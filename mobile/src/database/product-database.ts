import { randomUUID } from "expo-crypto";

import { db, getShop } from "@/database/database";

// Types
export type Category = {
  id: string;
  shop_id: number;
  name: string;
  description: string | null;
  created_at: string;
};

export type Product = {
  id: string;
  shop_id: number;
  category_id: string | null;
  product_name: string;
  description: string | null;
  brand: string | null;
  material: string | null;
  color: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
};

// Add a record to the synchronization queue
function addToSyncQueue(entityType: string, entityId: string) {
  db.runSync(
    `INSERT INTO sync_queue (
      id,
      entity_type,
      entity_id,
      operation
    )
    VALUES (?, ?, ?, 'upsert')
    ON CONFLICT(entity_type, entity_id)
    DO UPDATE SET
      operation = 'upsert',
      created_at = CURRENT_TIMESTAMP,
      last_error = NULL;`,
    [randomUUID(), entityType, entityId],
  );
}

// -------------------------
// CATEGORY FUNCTIONS
// -------------------------

export function createCategory(name: string, description?: string) {
  const shop = getShop();

  if (!shop) {
    throw new Error("No shop is registered.");
  }

  const cleanName = name.trim();

  if (!cleanName) {
    throw new Error("Category name is required.");
  }

  const id = randomUUID();

  db.withTransactionSync(() => {
    db.runSync(
      `INSERT INTO categories (
        id,
        shop_id,
        name,
        description
      )
      VALUES (?, ?, ?, ?);`,
      [id, shop.id, cleanName, description?.trim() || null],
    );

    addToSyncQueue("categories", id);
  });

  return id;
}

export function getCategories() {
  const shop = getShop();

  if (!shop) {
    return [];
  }

  return db.getAllSync<Category>(
    `SELECT *
     FROM categories
     WHERE shop_id = ?
     ORDER BY name COLLATE NOCASE ASC;`,
    [shop.id],
  );
}

export function updateCategory(id: string, name: string, description?: string) {
  const shop = getShop();

  if (!shop) {
    throw new Error("No shop is registered.");
  }

  const cleanName = name.trim();

  if (!cleanName) {
    throw new Error("Category name is required.");
  }

  db.withTransactionSync(() => {
    db.runSync(
      `UPDATE categories
       SET name = ?,
           description = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND shop_id = ?;`,
      [cleanName, description?.trim() || null, id, shop.id],
    );

    addToSyncQueue("categories", id);
  });
}

export function deleteCategory(id: string) {
  const shop = getShop();

  if (!shop) {
    throw new Error("No shop is registered.");
  }

  db.withTransactionSync(() => {
    db.runSync(
      `DELETE FROM categories
       WHERE id = ? AND shop_id = ?;`,
      [id, shop.id],
    );

    db.runSync(
      `DELETE FROM sync_queue
       WHERE entity_type = 'categories'
       AND entity_id = ?;`,
      [id],
    );
  });
}

// -------------------------
// PRODUCT FUNCTIONS
// -------------------------

type CreateProductInput = {
  product_name: string;
  category_id?: string | null;
  description?: string;
  brand?: string;
  material?: string;
  color?: string;
};

export function createProduct(input: CreateProductInput) {
  const shop = getShop();

  if (!shop) {
    throw new Error("No shop is registered.");
  }

  const productName = input.product_name.trim();

  if (!productName) {
    throw new Error("Product name is required.");
  }

  const id = randomUUID();

  db.withTransactionSync(() => {
    db.runSync(
      `INSERT INTO products (
        id,
        shop_id,
        category_id,
        product_name,
        description,
        brand,
        material,
        color
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        shop.id,
        input.category_id || null,
        productName,
        input.description?.trim() || null,
        input.brand?.trim() || null,
        input.material?.trim() || null,
        input.color?.trim() || null,
      ],
    );

    addToSyncQueue("products", id);
  });

  return id;
}

export function getProducts() {
  const shop = getShop();

  if (!shop) {
    return [];
  }

  return db.getAllSync<Product>(
    `SELECT *
     FROM products
     WHERE shop_id = ?
     ORDER BY created_at DESC;`,
    [shop.id],
  );
}

export function searchProducts(search: string) {
  const shop = getShop();

  if (!shop) {
    return [];
  }

  const term = `%${search.trim()}%`;

  return db.getAllSync<Product>(
    `SELECT *
     FROM products
     WHERE shop_id = ?
       AND is_active = 1
       AND (
         product_name LIKE ?
         OR brand LIKE ?
         OR material LIKE ?
         OR color LIKE ?
       )
     ORDER BY product_name COLLATE NOCASE ASC;`,
    [shop.id, term, term, term, term],
  );
}

export function updateProduct(id: string, input: CreateProductInput) {
  const shop = getShop();

  if (!shop) {
    throw new Error("No shop is registered.");
  }

  const productName = input.product_name.trim();

  if (!productName) {
    throw new Error("Product name is required.");
  }

  db.withTransactionSync(() => {
    db.runSync(
      `UPDATE products
       SET category_id = ?,
           product_name = ?,
           description = ?,
           brand = ?,
           material = ?,
           color = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND shop_id = ?;`,
      [
        input.category_id || null,
        productName,
        input.description?.trim() || null,
        input.brand?.trim() || null,
        input.material?.trim() || null,
        input.color?.trim() || null,
        id,
        shop.id,
      ],
    );

    addToSyncQueue("products", id);
  });
}

export function deactivateProduct(id: string) {
  const shop = getShop();

  if (!shop) {
    throw new Error("No shop is registered.");
  }

  db.withTransactionSync(() => {
    db.runSync(
      `UPDATE products
       SET is_active = 0,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND shop_id = ?;`,
      [id, shop.id],
    );

    addToSyncQueue("products", id);
  });
}
