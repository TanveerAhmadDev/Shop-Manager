import { Router } from "express";

import { createSale } from "../controllers/sales.controller.js";
import {
  getSales,
  getSaleById,
} from "../controllers/sales.query.controller.js";
import { addSalePayment } from "../controllers/payments.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/authorize.middleware.js";
import {
  cancelSaleReturn,
  completeSaleReturn,
  createSaleReturn,
  getSaleReturnById,
  getSaleReturns,
  inspectSaleReturn,
} from "../controllers/sales-returns.controller.js";
import { requireActiveSubscription } from "../middlewares/require-active-subscription.middleware.js";
import { pool } from "../config/db.js";

const router = Router();

// All sales routes require authentication
router.use(authenticate);

// Owner and helper can manage sales
router.use(authorizeRoles("owner", "helper"));

// Require a valid subscription or eligible grace period.
router.use(requireActiveSubscription);

// Create a new bill
router.post("/", createSale);

// Get all bills
router.get("/", getSales);

// Get one bill with its items and payments

// Record an additional payment
router.post("/:saleId/payments", addSalePayment);
router.get("/returns", getSaleReturns);

router.get("/returns/dashboard-sync", async (req, res) => {
  try {
    const shopId = req.user?.shopId;

    if (!shopId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const result = await pool.query(
      `SELECT id, return_total, status, updated_at
       FROM sale_returns
       WHERE shop_id = $1
       ORDER BY updated_at ASC`,
      [shopId],
    );

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Dashboard return sync error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to sync returns.",
    });
  }
});

router.get("/returns/:returnId", getSaleReturnById);

router.patch("/returns/:returnId/inspect", inspectSaleReturn);
router.post(
  "/returns/:returnId/complete",
  authorizeRoles("owner"),
  completeSaleReturn,
);
router.patch(
  "/returns/:returnId/cancel",
  authorizeRoles("owner"),
  cancelSaleReturn,
);
router.post("/:saleId/returns", createSaleReturn);

router.get("/:saleId", getSaleById);

export default router;
