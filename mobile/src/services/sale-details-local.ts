import { db, getShop } from "@/database/database";

// Sale information
export type SaleDetails = {
  id: string;
  cloud_id: string | null;
  sale_number: string;
  local_sale_number: string | null;
  sale_date: string;

  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  customer_address: string | null;

  subtotal_paisa: number;
  discount_paisa: number;
  tax_paisa: number;
  total_amount_paisa: number;

  paid_amount_paisa: number;
  exchange_credit_amount_paisa: number;
  balance_adjusted_amount_paisa: number;
  settled_amount_paisa: number;
  remaining_balance_paisa: number;

  actual_total_cost_paisa: number;
  actual_gross_profit_paisa: number;
  actual_profit_paisa: number;

  returned_sale_amount_paisa: number;
  returned_discount_paisa: number;
  returned_good_cost_paisa: number;
  returned_item_count: number;
  total_item_count: number;
  return_status: string | null;

  status: string | null;
  notes: string | null;
  sync_status: string;
};

// Individual furniture item
export type SaleDetailItem = {
  id: string;
  inventory_item_id: string | null;
  model_number: string | null;
  product_name: string;
  type: string | null;
  quantity: number;
  unit_sale_price_paisa: number;
  unit_cost_price_paisa: number;
};

// Payment history
export type SaleDetailPayment = {
  id: string;
  amount_paisa: number;
  payment_method: string | null;
  payment_date: string | null;
  reference_number: string | null;
  notes: string | null;
};

// Complete sale details
export type CompleteSaleDetails = {
  sale: SaleDetails;
  items: SaleDetailItem[];
  payments: SaleDetailPayment[];
};

// Get complete sale details from local SQLite
export function getSaleDetails(saleId: string): CompleteSaleDetails | null {
  const shop = getShop();

  if (!shop) {
    throw new Error("Shop not found on this device.");
  }

  const sale = db.getFirstSync<SaleDetails>(
    `SELECT *
     FROM sales
     WHERE id = ?
       AND shop_id = ?
     LIMIT 1;`,
    [saleId, shop.id],
  );

  if (!sale) {
    return null;
  }

  const items = db.getAllSync<SaleDetailItem>(
    `SELECT
       id,
       inventory_item_id,
       model_number,
       product_name,
       type,
       quantity,
       unit_sale_price_paisa,
       unit_cost_price_paisa
     FROM sale_items
     WHERE sale_id = ?
     ORDER BY created_at ASC;`,
    [saleId],
  );

  const payments = db.getAllSync<SaleDetailPayment>(
    `SELECT
       id,
       amount_paisa,
       payment_method,
       payment_date,
       reference_number,
       notes
     FROM payments
     WHERE sale_id = ?
     ORDER BY payment_date ASC, created_at ASC;`,
    [saleId],
  );

  return {
    sale,
    items,
    payments,
  };
}
