import { db, getShop } from "@/database/database";

export type InventoryStatus =
  | "all"
  | "in_stock"
  | "sold"
  | "damaged"
  | "returned"
  | "cancelled";

export type InventoryItem = {
  id: string;
  product_id: string;
  model_number: string;
  cost_price_paisa: number;
  status: string;
  created_at: string;
  product_name: string;
  brand: string | null;
  material: string | null;
  color: string | null;
  purchase_number: string;
};

export function getInventoryItems(
  search = "",
  status: InventoryStatus = "all",
) {
  const shop = getShop();

  if (!shop) {
    return [];
  }

  const searchTerm = `%${search.trim()}%`;

  return db.getAllSync<InventoryItem>(
    `SELECT
       inventory_items.id,
       inventory_items.product_id,
       inventory_items.model_number,
       inventory_items.cost_price_paisa,
       inventory_items.status,
       inventory_items.created_at,
       products.product_name,
       products.brand,
       products.material,
       products.color,
       purchases.purchase_number

     FROM inventory_items

     INNER JOIN products
       ON inventory_items.product_id = products.id

     INNER JOIN purchase_items
       ON inventory_items.purchase_item_id = purchase_items.id

     INNER JOIN purchases
       ON purchase_items.purchase_id = purchases.id

     WHERE inventory_items.shop_id = ?
       AND (? = 'all' OR inventory_items.status = ?)
       AND (
         inventory_items.model_number LIKE ?
         OR products.product_name LIKE ?
         OR products.brand LIKE ?
       )

     ORDER BY inventory_items.created_at DESC;`,
    [shop.id, status, status, searchTerm, searchTerm, searchTerm],
  );
}

export function getInventoryCounts() {
  const shop = getShop();

  if (!shop) {
    return {
      all: 0,
      in_stock: 0,
      sold: 0,
      damaged: 0,
      returned: 0,
      cancelled: 0,
    };
  }

  const result = db.getFirstSync<{
    total_count: number;
    in_stock: number;
    sold: number;
    damaged: number;
    returned: number;
    cancelled: number;
  }>(
    `SELECT
       COUNT(*) AS total_count,
       SUM(CASE WHEN status = 'in_stock' THEN 1 ELSE 0 END) AS in_stock,
       SUM(CASE WHEN status = 'sold' THEN 1 ELSE 0 END) AS sold,
       SUM(CASE WHEN status = 'damaged' THEN 1 ELSE 0 END) AS damaged,
       SUM(CASE WHEN status = 'returned' THEN 1 ELSE 0 END) AS returned,
       SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
     FROM inventory_items
     WHERE shop_id = ?;`,
    [shop.id],
  );

  return {
    all: result?.total_count ?? 0,
    in_stock: result?.in_stock ?? 0,
    sold: result?.sold ?? 0,
    damaged: result?.damaged ?? 0,
    returned: result?.returned ?? 0,
    cancelled: result?.cancelled ?? 0,
  };
}

export type InventoryItemDetails = InventoryItem & {
  purchase_date: string;
  purchase_quantity: number;
  unit_purchase_price_paisa: number;
  allocated_extra_cost_paisa: number;
  landed_unit_cost_paisa: number;
  quantity_remaining: number;
};

export type InventoryStatusHistory = {
  id: string;
  previous_status: string;
  new_status: string;
  reason: string | null;
  notes: string | null;
  adjusted_by: string | null;
  created_at: string;
};

export function getInventoryItemDetails(id: string) {
  const shop = getShop();

  if (!shop) {
    return null;
  }

  return db.getFirstSync<InventoryItemDetails>(
    `SELECT
       inventory_items.id,
       inventory_items.product_id,
       inventory_items.model_number,
       inventory_items.cost_price_paisa,
       inventory_items.status,
       inventory_items.created_at,
       products.product_name,
       products.brand,
       products.material,
       products.color,
       purchases.purchase_number,
       purchases.purchase_date,
       purchase_items.quantity AS purchase_quantity,
       purchase_items.unit_purchase_price_paisa,
       purchase_items.allocated_extra_cost_paisa,
       purchase_items.landed_unit_cost_paisa,
       purchase_items.quantity_remaining

     FROM inventory_items

     INNER JOIN products
       ON inventory_items.product_id = products.id

     INNER JOIN purchase_items
       ON inventory_items.purchase_item_id = purchase_items.id

     INNER JOIN purchases
       ON purchase_items.purchase_id = purchases.id

     WHERE inventory_items.id = ?
       AND inventory_items.shop_id = ?;`,
    [id, shop.id],
  );
}

export function getInventoryStatusHistory(inventoryItemId: string) {
  const shop = getShop();

  if (!shop) {
    return [];
  }

  return db.getAllSync<InventoryStatusHistory>(
    `SELECT
       id,
       previous_status,
       new_status,
       reason,
       notes,
       adjusted_by,
       created_at

     FROM inventory_adjustments

     WHERE inventory_item_id = ?
       AND shop_id = ?

     ORDER BY created_at DESC;`,
    [inventoryItemId, shop.id],
  );
}

export function getInventoryItemByModelNumber(modelNumber: string) {
  return db.getFirstSync<{ id: string }>(
    `SELECT id
     FROM inventory_items
     WHERE model_number = ?
     LIMIT 1;`,
    [modelNumber.trim()],
  );
}
