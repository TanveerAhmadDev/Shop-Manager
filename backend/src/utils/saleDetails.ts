import type { Pool, PoolClient } from "pg";

type Queryable = Pool | PoolClient;
type Row = Record<string, any>;

export interface SaleDetails {
  sale: Row;
  items: Row[];
  payments: Row[];
}

const money = (value: number): number => Number(value.toFixed(2));

function groupBy(rows: Row[], key: string): Map<string, Row[]> {
  const groups = new Map<string, Row[]>();

  for (const { [key]: groupKey, ...row } of rows) {
    const group = groups.get(groupKey);

    if (group) group.push(row);
    else groups.set(groupKey, [row]);
  }

  return groups;
}

// Remaining customer balance of one sale (alias "s"), after payments,
// exchange credit and completed returns.
export const SALE_BALANCE_SQL = `
  GREATEST(
    0,
    s.total_amount
    - COALESCE((
        SELECT SUM(bp.amount)
        FROM payments bp
        WHERE bp.sale_id = s.id
      ), 0)
    - COALESCE((
        SELECT SUM(bc.exchange_credit_amount)
        FROM sale_returns bc
        WHERE bc.replacement_sale_id = s.id
          AND bc.status = 'completed'
      ), 0)
    - COALESCE((
        SELECT SUM(ba.balance_adjusted_amount)
        FROM sale_returns ba
        WHERE ba.sale_id = s.id
          AND ba.status = 'completed'
      ), 0)
  )
`;

// Load complete bills (sale, items, payments and profit) in four queries,
// however many sales are requested. Keeps the order of saleIds.
export async function loadSaleDetails(
  db: Queryable,
  shopId: string,
  saleIds: string[],
): Promise<SaleDetails[]> {
  if (saleIds.length === 0) return [];

  const salesResult = await db.query(
    `
    SELECT
      s.*,

      -- Shop information
      sh.shop_name AS shop_name,
      sh.phone AS shop_phone,
      sh.address AS shop_address,
      sh.printing_enabled AS printing_enabled,

      -- Customer information
      c.customer_name,
      c.phone AS phone,
      c.email AS customer_email,
      c.address AS customer_address,

      -- Payment and settlement information
      settlement.paid_amount,
      settlement.exchange_credit_amount,
      settlement.balance_adjusted_amount,

      (
        settlement.paid_amount
        + settlement.exchange_credit_amount
        + settlement.balance_adjusted_amount
      ) AS settled_amount,

      (
        s.total_amount
        - settlement.paid_amount
        - settlement.exchange_credit_amount
        - settlement.balance_adjusted_amount
      ) AS remaining_balance

    FROM sales s

    LEFT JOIN shops sh ON sh.id = s.shop_id
    LEFT JOIN customers c ON c.id = s.customer_id

    LEFT JOIN LATERAL (
      SELECT
        COALESCE((
          SELECT SUM(p.amount)
          FROM payments p
          WHERE p.sale_id = s.id
            AND p.shop_id = s.shop_id
        ), 0) AS paid_amount,

        COALESCE((
          SELECT SUM(sr.exchange_credit_amount)
          FROM sale_returns sr
          WHERE sr.replacement_sale_id = s.id
            AND sr.shop_id = s.shop_id
            AND sr.status = 'completed'
        ), 0) AS exchange_credit_amount,

        COALESCE((
          SELECT SUM(sr.balance_adjusted_amount)
          FROM sale_returns sr
          WHERE sr.sale_id = s.id
            AND sr.shop_id = s.shop_id
            AND sr.status = 'completed'
        ), 0) AS balance_adjusted_amount
    ) settlement ON TRUE

    WHERE s.shop_id = $1
      AND s.id = ANY($2::uuid[])
    `,
    [shopId, saleIds],
  );

  const itemsResult = await db.query(
    `
    SELECT
      si.sale_id,
      si.id,

      CASE
        WHEN si.inventory_item_id IS NULL THEN 'bulk'
        ELSE 'individual'
      END AS type,

      si.inventory_item_id,
      si.model_number,
      si.product_name,
      si.quantity,
      si.unit_sale_price,
      si.unit_cost_price,

      -- Whether this item already has a pending or completed return.
      EXISTS (
        SELECT 1
        FROM sale_return_items sri
        JOIN sale_returns sr ON sr.id = sri.sale_return_id
        WHERE sri.sale_item_id = si.id
          AND sr.shop_id = $1
          AND sr.status IN ('pending', 'completed')
      ) AS has_return_request

    FROM sale_items si
    JOIN sales s ON s.id = si.sale_id AND s.shop_id = $1
    WHERE si.sale_id = ANY($2::uuid[])
    ORDER BY si.created_at, si.id
    `,
    [shopId, saleIds],
  );

  // Completed returns. Only items in good condition go back into stock,
  // so only they recover their cost.
  const returnsResult = await db.query(
    `
    SELECT
      sr.sale_id,
      COALESCE(SUM(sri.unit_sale_price), 0) AS returned_sale_amount,
      COALESCE(SUM(sri.allocated_discount), 0) AS returned_discount,
      COALESCE(
        SUM(sri.unit_cost_price) FILTER (WHERE sri.condition = 'good'),
        0
      ) AS returned_good_cost,
      COUNT(DISTINCT sri.inventory_item_id)::int AS returned_item_count
    FROM sale_returns sr
    JOIN sale_return_items sri ON sri.sale_return_id = sr.id
    WHERE sr.shop_id = $1
      AND sr.sale_id = ANY($2::uuid[])
      AND sr.status = 'completed'
      AND sri.status = 'completed'
    GROUP BY sr.sale_id
    `,
    [shopId, saleIds],
  );

  const paymentsResult = await db.query(
    `
    SELECT
      sale_id,
      id,
      amount,
      payment_method,
      payment_date,
      reference_number,
      notes
    FROM payments
    WHERE shop_id = $1
      AND sale_id = ANY($2::uuid[])
    ORDER BY payment_date DESC
    `,
    [shopId, saleIds],
  );

  const items = groupBy(itemsResult.rows, "sale_id");
  const payments = groupBy(paymentsResult.rows, "sale_id");
  const returns = new Map(
    returnsResult.rows.map((row) => [row.sale_id as string, row]),
  );
  const sales = new Map(salesResult.rows.map((row) => [row.id as string, row]));

  return saleIds.flatMap((saleId) => {
    const sale = sales.get(saleId);
    if (!sale) return [];

    const saleItems = items.get(saleId) ?? [];
    const returned = returns.get(saleId);

    const originalTotalCost = saleItems.reduce(
      (sum, item) =>
        sum + Number(item.unit_cost_price || 0) * Number(item.quantity || 1),
      0,
    );
    const totalItemCount = saleItems.reduce(
      (sum, item) => sum + Number(item.quantity || 1),
      0,
    );

    const returnedSaleAmount = Number(returned?.returned_sale_amount ?? 0);
    const returnedDiscount = Number(returned?.returned_discount ?? 0);
    const returnedGoodCost = Number(returned?.returned_good_cost ?? 0);
    const returnedItemCount = Number(returned?.returned_item_count ?? 0);

    const actualTotalCost = Math.max(0, originalTotalCost - returnedGoodCost);

    // Tax is excluded from profit.
    const actualGrossProfit =
      Number(sale.subtotal || 0) - returnedSaleAmount - actualTotalCost;

    const actualProfit =
      sale.status === "completed"
        ? actualGrossProfit - Number(sale.discount || 0) + returnedDiscount
        : 0;

    return [
      {
        sale: {
          ...sale,
          returned_sale_amount: money(returnedSaleAmount),
          returned_discount: money(returnedDiscount),
          returned_good_cost: money(returnedGoodCost),
          returned_item_count: returnedItemCount,
          total_item_count: totalItemCount,
          return_status:
            returnedItemCount === 0
              ? "none"
              : returnedItemCount >= totalItemCount
                ? "fully_returned"
                : "partially_returned",
          actual_total_cost: money(actualTotalCost),
          actual_gross_profit: money(actualGrossProfit),
          actual_profit: money(actualProfit),
        },
        items: saleItems,
        payments: payments.get(saleId) ?? [],
      },
    ];
  });
}
