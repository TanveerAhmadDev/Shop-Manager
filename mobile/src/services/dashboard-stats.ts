import { db, getShop } from "@/database/database";

export type DashboardStats = {
  todaySalesPaisa: number;
  stockItems: number;
  customers: number;
  pendingBalancePaisa: number;
};

export function getDashboardStats(): DashboardStats {
  const shop = getShop();

  if (!shop) {
    return {
      todaySalesPaisa: 0,
      stockItems: 0,
      customers: 0,
      pendingBalancePaisa: 0,
    };
  }

  // Today's sales
  const sales = db.getFirstSync<{ total: number }>(
    `SELECT COALESCE(SUM(total_amount_paisa), 0) AS total
     FROM sales
     WHERE shop_id = ?
       AND date(sale_date, 'localtime') = date('now', 'localtime')
       AND COALESCE(status, '') <> 'cancelled';`,
    [shop.id],
  );

  // Furniture units currently available
  const inventory = db.getFirstSync<{ total: number }>(
    `SELECT COUNT(*) AS total
     FROM inventory_items
     WHERE shop_id = ?
       AND status = 'in_stock';`,
    [shop.id],
  );

  // Total registered customers
  const customers = db.getFirstSync<{ total: number }>(
    `SELECT COUNT(*) AS total
     FROM customers
     WHERE shop_id = ?;`,
    [shop.id],
  );

  // Outstanding customer balance
  const balance = db.getFirstSync<{ total: number }>(
    `SELECT COALESCE(SUM(remaining_balance_paisa), 0) AS total
     FROM sales
     WHERE shop_id = ?
       AND COALESCE(status, '') <> 'cancelled';`,
    [shop.id],
  );

  return {
    todaySalesPaisa: sales?.total ?? 0,
    stockItems: inventory?.total ?? 0,
    customers: customers?.total ?? 0,
    pendingBalancePaisa: Math.round(balance?.total ?? 0),
  };
}
