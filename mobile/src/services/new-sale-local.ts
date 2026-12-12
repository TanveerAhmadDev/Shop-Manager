import { db } from "@/database/database";
import type { LocalCustomer } from "@/services/customer-local";

export type NewSaleInventoryItem = {
  id: string;
  shop_id: number;
  product_id: string;
  purchase_item_id: string;
  model_number: string;
  cost_price_paisa: number;
  status: string;
  product_name: string;
  brand: string | null;
  material: string | null;
  color: string | null;
};

export function getNewSaleCustomers(shopId: number): LocalCustomer[] {
  return db.getAllSync<LocalCustomer>(
    `SELECT *
     FROM customers
     WHERE shop_id = ?
     ORDER BY name COLLATE NOCASE ASC;`,
    [shopId],
  );
}

export function getAvailableSaleInventory(
  shopId: number,
): NewSaleInventoryItem[] {
  return db.getAllSync<NewSaleInventoryItem>(
    `SELECT
       i.id,
       i.shop_id,
       i.product_id,
       i.purchase_item_id,
       i.model_number,
       i.cost_price_paisa,
       i.status,
       p.product_name,
       p.brand,
       p.material,
       p.color
     FROM inventory_items i
     INNER JOIN products p ON p.id = i.product_id
     WHERE i.shop_id = ?
       AND i.status = 'in_stock'
       AND p.is_active = 1
     ORDER BY i.created_at DESC;`,
    [shopId],
  );
}

export function searchAvailableSaleInventory(
  shopId: number,
  search: string,
): NewSaleInventoryItem[] {
  const keyword = `%${search.trim()}%`;

  return db.getAllSync<NewSaleInventoryItem>(
    `SELECT
       i.id,
       i.shop_id,
       i.product_id,
       i.purchase_item_id,
       i.model_number,
       i.cost_price_paisa,
       i.status,
       p.product_name,
       p.brand,
       p.material,
       p.color
     FROM inventory_items i
     INNER JOIN products p ON p.id = i.product_id
     WHERE i.shop_id = ?
       AND i.status = 'in_stock'
       AND p.is_active = 1
       AND (
         i.model_number LIKE ?
         OR p.product_name LIKE ?
         OR p.brand LIKE ?
       )
     ORDER BY i.created_at DESC
     LIMIT 50;`,
    [shopId, keyword, keyword, keyword],
  );
}
