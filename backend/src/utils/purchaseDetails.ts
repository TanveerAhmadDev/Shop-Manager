import type { Pool, PoolClient } from "pg";

type Queryable = Pool | PoolClient;
type Row = Record<string, any>;

export interface PurchaseDetails {
  purchase: Row;
  items: Row[];
}

// Load complete purchases (header, lines and generated inventory) in three
// queries, however many are requested. Keeps the order of purchaseIds.
export async function loadPurchaseDetails(
  db: Queryable,
  shopId: string,
  purchaseIds: string[],
): Promise<PurchaseDetails[]> {
  if (purchaseIds.length === 0) return [];

  const purchasesResult = await db.query(
    `
    SELECT
      p.*,

      COALESCE(ss.supplier_names, old_supplier.supplier_name) AS supplier_name,
      ss.suppliers,
      COALESCE(ss.supplier_count, 0) AS supplier_count,
      sh.printing_enabled AS printing_enabled

    FROM purchases p

    LEFT JOIN suppliers old_supplier
      ON old_supplier.id = p.supplier_id
     AND old_supplier.shop_id = p.shop_id

    LEFT JOIN LATERAL (
      SELECT
        STRING_AGG(DISTINCT s.supplier_name, ', ' ORDER BY s.supplier_name)
          AS supplier_names,

        COALESCE(
          JSONB_AGG(
            DISTINCT JSONB_BUILD_OBJECT(
              'id', s.id,
              'supplier_name', s.supplier_name,
              'phone', s.phone,
              'email', s.email,
              'address', s.address
            )
          ) FILTER (WHERE s.id IS NOT NULL),
          '[]'::jsonb
        ) AS suppliers,

        COUNT(DISTINCT s.id)::INTEGER AS supplier_count

      FROM purchase_items pi
      LEFT JOIN suppliers s
        ON s.id = pi.supplier_id
       AND s.shop_id = p.shop_id
      WHERE pi.purchase_id = p.id
    ) ss ON TRUE

    LEFT JOIN shops sh ON sh.id = p.shop_id

    WHERE p.shop_id = $1
      AND p.id = ANY($2::uuid[])
    `,
    [shopId, purchaseIds],
  );

  const itemsResult = await db.query(
    `
    SELECT
      pi.purchase_id,
      pi.id AS purchase_item_id,
      pi.product_id,
      pr.product_name,

      pi.supplier_id,
      s.supplier_name,
      s.phone AS supplier_phone,
      s.email AS supplier_email,

      pi.quantity,
      pi.unit_purchase_price,
      pi.allocated_extra_cost,
      pi.landed_unit_cost

    FROM purchase_items pi

    JOIN products pr
      ON pr.id = pi.product_id
     AND pr.shop_id = $1

    LEFT JOIN suppliers s
      ON s.id = pi.supplier_id
     AND s.shop_id = $1

    WHERE pi.purchase_id = ANY($2::uuid[])
    ORDER BY pi.created_at, pi.id
    `,
    [shopId, purchaseIds],
  );

  const inventoryResult = await db.query(
    `
    SELECT
      i.id,
      i.purchase_item_id,
      i.model_number,
      i.cost_price,
      i.status,
      i.created_at
    FROM inventory_items i
    JOIN purchase_items pi ON pi.id = i.purchase_item_id
    WHERE i.shop_id = $1
      AND pi.purchase_id = ANY($2::uuid[])
    ORDER BY i.model_number
    `,
    [shopId, purchaseIds],
  );

  const inventory = new Map<string, Row[]>();

  for (const row of inventoryResult.rows) {
    const rows = inventory.get(row.purchase_item_id) ?? [];
    rows.push(row);
    inventory.set(row.purchase_item_id, rows);
  }

  const items = new Map<string, Row[]>();

  for (const { purchase_id, ...row } of itemsResult.rows) {
    const rows = items.get(purchase_id) ?? [];
    const units = inventory.get(row.purchase_item_id) ?? [];

    rows.push({
      ...row,
      // Units of this line that are still for sale.
      quantity_remaining: units.filter((unit) => unit.status === "in_stock")
        .length,
      inventory: units,
    });
    items.set(purchase_id, rows);
  }

  const purchases = new Map(
    purchasesResult.rows.map((row) => [row.id as string, row]),
  );

  return purchaseIds.flatMap((id) => {
    const purchase = purchases.get(id);
    return purchase ? [{ purchase, items: items.get(id) ?? [] }] : [];
  });
}
