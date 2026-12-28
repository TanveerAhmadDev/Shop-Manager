import type { NextFunction, Request, Response } from "express";
import type { PoolClient } from "pg";

import { pool } from "../config/db.js";
import { loadPurchaseDetails } from "../utils/purchaseDetails.js";
import { loadSaleDetails } from "../utils/saleDetails.js";
import { getSubscriptionAccess } from "../utils/subscriptionAccess.js";

// How many complete records are sent in one response.
const SALES_PER_RESPONSE = 100;
const PURCHASES_PER_RESPONSE = 25;

// NOW() is the start time of a transaction, so a record can become visible
// slightly after its own timestamp. Overlapping the next pull covers that.
const CURSOR_OVERLAP = "2 minutes";

const CURSOR_PATTERN = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{1,6})?$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// True for rows created or updated since the cursor ($2). No cursor = all rows.
const changed = (alias: string): string => `(
  $2::timestamp IS NULL
  OR ${alias}.updated_at >= $2::timestamp
  OR ${alias}.created_at >= $2::timestamp
)`;

async function getRows(
  client: PoolClient,
  sql: string,
  values: unknown[],
): Promise<Record<string, unknown>[]> {
  return (await client.query(sql, values)).rows;
}

async function getIds(
  client: PoolClient,
  sql: string,
  values: unknown[],
): Promise<string[]> {
  return (await client.query<{ id: string }>(sql, values)).rows.map(
    (row) => row.id,
  );
}

/**
 * GET /api/v1/sync/pull?cursor=...
 *
 * Everything that changed in the shop since the last pull, in one request.
 * Without a cursor the whole shop is returned. If more sales or purchases
 * changed than fit in one response, their IDs are listed and the app gets
 * them from POST /sync/details.
 */
export const pullChanges = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { shopId, role } = req.user!;
  const cursor =
    typeof req.query.cursor === "string" && req.query.cursor
      ? req.query.cursor
      : null;

  if (cursor !== null && !CURSOR_PATTERN.test(cursor)) {
    res.status(400).json({ success: false, message: "Invalid sync cursor." });
    return;
  }

  try {
    const access = await getSubscriptionAccess(shopId);
    const client = await pool.connect();

    try {
      // One snapshot, so records and the records they point to always match.
      await client.query(
        "BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
      );

      const values = [shopId, cursor];

      const cursorResult = await client.query<{ cursor: string }>(
        `SELECT TO_CHAR(
           LOCALTIMESTAMP - INTERVAL '${CURSOR_OVERLAP}',
           'YYYY-MM-DD HH24:MI:SS.US'
         ) AS cursor`,
      );

      const [shop] = await getRows(
        client,
        `SELECT id, shop_name, phone, email, address, model_code_prefix,
                printing_enabled,
                (SELECT full_name
                 FROM users
                 WHERE shop_id = shops.id AND role = 'owner'
                 ORDER BY created_at
                 LIMIT 1) AS owner_name
         FROM shops
         WHERE id = $1`,
        [shopId],
      );

      const categories = await getRows(
        client,
        `SELECT id, name, description, created_at, updated_at
         FROM categories t
         WHERE shop_id = $1 AND ${changed("t")}`,
        values,
      );

      const products = await getRows(
        client,
        `SELECT id, category_id, product_name, description, brand, material,
                color, is_active, created_at, updated_at
         FROM products t
         WHERE shop_id = $1 AND ${changed("t")}`,
        values,
      );

      const customers = await getRows(
        client,
        `SELECT id, customer_name, phone, email, address, created_at, updated_at
         FROM customers t
         WHERE shop_id = $1 AND ${changed("t")}`,
        values,
      );

      const suppliers = await getRows(
        client,
        `SELECT id, supplier_name, phone, email, address, notes, created_at,
                updated_at
         FROM suppliers t
         WHERE shop_id = $1 AND ${changed("t")}`,
        values,
      );

      const warrantyPolicies = await getRows(
        client,
        `SELECT id, name, duration_value, duration_unit, coverage, exclusions,
                terms, is_active, created_at, updated_at
         FROM warranty_policies t
         WHERE shop_id = $1 AND ${changed("t")}`,
        values,
      );

      const expenseCategories = await getRows(
        client,
        `SELECT id, category_name, expense_type, created_at
         FROM expense_categories
         WHERE shop_id = $1
           AND ($2::timestamp IS NULL OR created_at >= $2::timestamp)`,
        values,
      );

      // Helpers can record expenses but not read them.
      const expenses =
        role === "owner" && access.allowed
          ? await getRows(
              client,
              `SELECT id, category_id, title, description, amount, expense_type,
                      expense_date, payment_method, reference_number,
                      created_at, updated_at
               FROM expenses t
               WHERE shop_id = $1 AND ${changed("t")}`,
              values,
            )
          : [];

      const purchaseIds = await getIds(
        client,
        `SELECT id
         FROM purchases t
         WHERE shop_id = $1 AND ${changed("t")}
         ORDER BY created_at, id`,
        values,
      );

      const purchases = await loadPurchaseDetails(
        client,
        shopId,
        purchaseIds.slice(0, PURCHASES_PER_RESPONSE),
      );

      // Status changes of units (sold, returned, damaged). A full pull does
      // not need them, because purchases already include their units.
      const inventoryChanges =
        cursor === null
          ? []
          : await getRows(
              client,
              `SELECT i.id, i.status, pi.purchase_id
               FROM inventory_items i
               JOIN purchase_items pi ON pi.id = i.purchase_item_id
               WHERE i.shop_id = $1
                 AND i.updated_at >= $2::timestamp`,
              values,
            );

      const inventoryAdjustments = await getRows(
        client,
        `SELECT id, inventory_item_id, previous_status, new_status, reason,
                notes, adjusted_by, created_at
         FROM inventory_adjustments
         WHERE shop_id = $1
           AND ($2::timestamp IS NULL OR created_at >= $2::timestamp)
         ORDER BY created_at`,
        values,
      );

      let saleIds: string[] = [];
      let saleReturns: Record<string, unknown>[] = [];

      if (access.allowed) {
        // Payments, returns and customer edits change a bill
        // without touching the sales row itself.
        saleIds = await getIds(
          client,
          `SELECT s.id
           FROM sales s
           WHERE s.shop_id = $1
             AND (
               ${changed("s")}
               OR s.id IN (
                 SELECT p.sale_id
                 FROM payments p
                 WHERE p.shop_id = $1 AND p.created_at >= $2::timestamp
                 UNION
                 SELECT r.sale_id
                 FROM sale_returns r
                 WHERE r.shop_id = $1 AND r.updated_at >= $2::timestamp
                 UNION
                 SELECT r.replacement_sale_id
                 FROM sale_returns r
                 WHERE r.shop_id = $1
                   AND r.updated_at >= $2::timestamp
                   AND r.replacement_sale_id IS NOT NULL
               )
               OR s.customer_id IN (
                 SELECT c.id
                 FROM customers c
                 WHERE c.shop_id = $1 AND c.updated_at >= $2::timestamp
               )
             )
           ORDER BY s.sale_date DESC, s.id`,
          values,
        );

        saleReturns = await getRows(
          client,
          `SELECT id, return_total, status, updated_at
           FROM sale_returns t
           WHERE shop_id = $1 AND ${changed("t")}`,
          values,
        );
      }

      const sales = await loadSaleDetails(
        client,
        shopId,
        saleIds.slice(0, SALES_PER_RESPONSE),
      );

      // Deleted rows leave nothing behind to send. The app compares these
      // counts with its own and asks for the IDs only when they differ.
      const [counts] = await getRows(
        client,
        `SELECT
           (SELECT COUNT(*)::int FROM suppliers WHERE shop_id = $1) AS suppliers,
           (SELECT COUNT(*)::int FROM expenses WHERE shop_id = $1) AS expenses`,
        [shopId],
      );

      await client.query("COMMIT");

      res.status(200).json({
        success: true,
        data: {
          cursor: cursorResult.rows[0].cursor,
          full: cursor === null,
          role,
          shop,
          subscription: access.subscription && {
            status: access.subscription.status,
            access_expires_at: access.subscription.access_expires_at,
            has_eligible_pending_payment:
              access.subscription.has_eligible_pending_payment,
          },
          // Sales and expenses are left out while the subscription is not
          // active. Purchases are not, because the stock comes with them.
          blocked_message: access.allowed ? null : access.message,
          categories,
          products,
          customers,
          suppliers,
          warranty_policies: warrantyPolicies,
          expense_categories: expenseCategories,
          expenses,
          purchases,
          more_purchase_ids: purchaseIds.slice(PURCHASES_PER_RESPONSE),
          inventory_changes: inventoryChanges,
          inventory_adjustments: inventoryAdjustments,
          sales,
          more_sale_ids: saleIds.slice(SALES_PER_RESPONSE),
          sale_returns: saleReturns,
          counts: {
            suppliers: counts.suppliers,
            expenses: role === "owner" ? counts.expenses : null,
          },
        },
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    next(error);
  }
};

const isIdList = (value: unknown, limit: number): value is string[] =>
  Array.isArray(value) &&
  value.length <= limit &&
  value.every((id) => typeof id === "string" && UUID_PATTERN.test(id));

/** POST /api/v1/sync/details: complete sales and purchases by ID. */
export const getSyncDetails = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { shopId } = req.user!;
    const { sale_ids: saleIds = [], purchase_ids: purchaseIds = [] } =
      req.body ?? {};

    if (
      !isIdList(saleIds, SALES_PER_RESPONSE) ||
      !isIdList(purchaseIds, PURCHASES_PER_RESPONSE)
    ) {
      res.status(400).json({
        success: false,
        message: `Request at most ${SALES_PER_RESPONSE} sales and ${PURCHASES_PER_RESPONSE} purchases by ID.`,
      });
      return;
    }

    if (saleIds.length > 0) {
      const access = await getSubscriptionAccess(shopId);

      if (!access.allowed) {
        res.status(403).json({
          success: false,
          code: access.code,
          message: access.message,
        });
        return;
      }
    }

    res.status(200).json({
      success: true,
      data: {
        purchases: await loadPurchaseDetails(pool, shopId, purchaseIds),
        sales: await loadSaleDetails(pool, shopId, saleIds),
      },
    });
  } catch (error) {
    next(error);
  }
};

const ID_QUERIES: Record<string, string> = {
  suppliers: "SELECT id FROM suppliers WHERE shop_id = $1",
  expenses: "SELECT id FROM expenses WHERE shop_id = $1",
};

/** GET /api/v1/sync/ids?entity=...: IDs that still exist, to find deletions. */
export const getSyncIds = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { shopId, role } = req.user!;
    const entity = String(req.query.entity ?? "");

    if (!Object.hasOwn(ID_QUERIES, entity)) {
      res.status(400).json({ success: false, message: "Unknown record type." });
      return;
    }

    if (entity === "expenses" && role !== "owner") {
      res.status(403).json({
        success: false,
        message: "You do not have permission to perform this action.",
      });
      return;
    }

    const result = await pool.query<{ id: string }>(ID_QUERIES[entity], [
      shopId,
    ]);

    res.status(200).json({
      success: true,
      data: result.rows.map((row) => row.id),
    });
  } catch (error) {
    next(error);
  }
};
