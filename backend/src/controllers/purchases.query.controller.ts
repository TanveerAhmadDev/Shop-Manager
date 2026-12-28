import { Request, Response } from "express";
import { pool } from "../config/db.js";
import { loadPurchaseDetails } from "../utils/purchaseDetails.js";

// GET /api/v1/purchases
export const getPurchases = async (req: Request, res: Response) => {
  try {
    const shopId = req.user!.shopId;

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));
    const offset = (page - 1) * limit;

    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : null;

    const fromDate = typeof req.query.from === "string" ? req.query.from : null;
    const toDate = typeof req.query.to === "string" ? req.query.to : null;

    if (
      (fromDate && isNaN(Date.parse(fromDate))) ||
      (toDate && isNaN(Date.parse(toDate)))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid date filter.",
      });
    }

    const values = [shopId, search, fromDate, toDate];

    const filter = `
      WHERE p.shop_id = $1
        AND (
          $2::text IS NULL
          OR p.purchase_number ILIKE '%' || $2 || '%'
          OR COALESCE(ss.supplier_names, old_supplier.supplier_name, '')
             ILIKE '%' || $2 || '%'
        )
        AND ($3::date IS NULL OR p.purchase_date >= $3::date)
        AND ($4::date IS NULL OR p.purchase_date < $4::date + INTERVAL '1 day')
    `;

    const supplierJoin = `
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
                'phone', s.phone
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
    `;

    const countResult = await pool.query(
      `
      SELECT COUNT(*)::INTEGER AS total
      FROM purchases p
      ${supplierJoin}
      ${filter}
      `,
      values,
    );

    const purchasesResult = await pool.query(
      `
      SELECT
        p.id,
        p.purchase_number,
        p.purchase_date,
        p.subtotal,
        p.transport_cost,
        p.other_cost,
        p.total_amount,
        p.status,
        p.notes,

        COALESCE(
          ss.supplier_names,
          old_supplier.supplier_name
        ) AS supplier_name,

        ss.suppliers,
        COALESCE(ss.supplier_count, 0) AS supplier_count,

        COALESCE(item_summary.total_quantity, 0) AS total_quantity,
        COALESCE(item_summary.total_lines, 0) AS total_lines

      FROM purchases p

      ${supplierJoin}

      LEFT JOIN LATERAL (
        SELECT
          SUM(pi.quantity)::INTEGER AS total_quantity,
          COUNT(pi.id)::INTEGER AS total_lines
        FROM purchase_items pi
        WHERE pi.purchase_id = p.id
      ) item_summary ON TRUE

      ${filter}

      ORDER BY p.purchase_date DESC, p.created_at DESC
      LIMIT $5 OFFSET $6
      `,
      [...values, limit, offset],
    );

    const total = countResult.rows[0].total;

    return res.status(200).json({
      success: true,
      data: purchasesResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Get purchases error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch purchases.",
    });
  }
};

// GET /api/v1/purchases/:purchaseId
export const getPurchaseById = async (req: Request, res: Response) => {
  try {
    const { purchaseId } = req.params;
    const shopId = req.user!.shopId;

    const [details] = await loadPurchaseDetails(pool, shopId, [
      String(purchaseId),
    ]);

    if (!details) {
      return res.status(404).json({
        success: false,
        message: "Purchase not found.",
      });
    }

    return res.status(200).json({ success: true, data: details });
  } catch (error) {
    console.error("Get purchase details error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch purchase details.",
    });
  }
};
