import { Request, Response } from "express";
import { pool } from "../config/db.js";
import type { PaymentMethod } from "../types/sales.types.js";
import { parseClientDate } from "../utils/clientDate.js";

const allowedMethods: PaymentMethod[] = [
  "cash",
  "bank",
  "easypaisa",
  "jazzcash",
  "other",
];

// POST /api/v1/sales/:saleId/payments

export const addSalePayment = async (req: Request, res: Response) => {
  const client = await pool.connect();

  let transactionStarted = false;

  try {
    const { saleId } = req.params;
    const shopId = req.user!.shopId;

    const {
      amount,
      payment_method,
      reference_number,
      notes,
      client_request_id,
      payment_date,
    } = req.body;

    // ----------------------------------------
    // 1. Validate request ID
    // ----------------------------------------

    if (
      client_request_id !== undefined &&
      client_request_id !== null &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        client_request_id,
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid client request ID.",
      });
    }

    // ----------------------------------------
    // 2. Validate payment
    // ----------------------------------------

    const paymentAmount = Number(amount);

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Payment amount must be greater than zero.",
      });
    }

    if (!allowedMethods.includes(payment_method)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment method.",
      });
    }

    const paymentPaisa = Math.round(paymentAmount * 100);

    if (!Number.isSafeInteger(paymentPaisa) || paymentPaisa <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment amount.",
      });
    }

    const cleanReference = reference_number?.trim() || null;
    const cleanNotes = notes?.trim() || null;

    // ----------------------------------------
    // 3. Start transaction
    // ----------------------------------------

    await client.query("BEGIN");
    transactionStarted = true;

    // Lock the sale so simultaneous payments
    // cannot exceed its remaining balance.
    const saleResult = await client.query(
      `
      SELECT id, total_amount, status
      FROM sales
      WHERE id = $1
        AND shop_id = $2
      FOR UPDATE
      `,
      [saleId, shopId],
    );

    if (saleResult.rows.length === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(404).json({
        success: false,
        message: "Sale not found.",
      });
    }

    const sale = saleResult.rows[0];

    // ----------------------------------------
    // 4. Check for an existing payment request
    // ----------------------------------------

    if (client_request_id) {
      const existingResult = await client.query(
        `
        SELECT *
        FROM payments
        WHERE shop_id = $1
          AND client_request_id = $2
        LIMIT 1
        `,
        [shopId, client_request_id],
      );

      if (existingResult.rows.length > 0) {
        const existingPayment = existingResult.rows[0];

        // Prevent accidentally reusing one request ID
        // for another sale or different payment details.
        const sameRequest =
          existingPayment.sale_id === saleId &&
          Math.round(Number(existingPayment.amount) * 100) === paymentPaisa &&
          existingPayment.payment_method === payment_method &&
          existingPayment.reference_number === cleanReference &&
          existingPayment.notes === cleanNotes;

        if (!sameRequest) {
          await client.query("ROLLBACK");
          transactionStarted = false;

          return res.status(409).json({
            success: false,
            message:
              "This payment request ID has already been used with different payment details.",
          });
        }

        // Calculate the current settlement, including
        // the payment that was already recorded.
        const settlementResult = await client.query(
          `
          SELECT
            COALESCE(
              (
                SELECT SUM(amount)
                FROM payments
                WHERE sale_id = $1 AND shop_id = $2
              ), 0
            ) AS paid_amount,

            COALESCE(
              (
                SELECT SUM(exchange_credit_amount)
                FROM sale_returns
                WHERE replacement_sale_id = $1
                  AND shop_id = $2
                  AND status = 'completed'
              ), 0
            ) AS exchange_credit_amount,

            COALESCE(
              (
                SELECT SUM(balance_adjusted_amount)
                FROM sale_returns
                WHERE sale_id = $1
                  AND shop_id = $2
                  AND status = 'completed'
              ), 0
            ) AS balance_adjusted_amount
          `,
          [saleId, shopId],
        );

        const settlement = settlementResult.rows[0];

        const totalPaisa = Math.round(Number(sale.total_amount) * 100);

        const paidPaisa = Math.round(Number(settlement.paid_amount) * 100);

        const exchangeCreditPaisa = Math.round(
          Number(settlement.exchange_credit_amount) * 100,
        );

        const adjustedBalancePaisa = Math.round(
          Number(settlement.balance_adjusted_amount) * 100,
        );

        const remainingPaisa =
          totalPaisa - paidPaisa - exchangeCreditPaisa - adjustedBalancePaisa;

        await client.query("COMMIT");
        transactionStarted = false;

        return res.status(200).json({
          success: true,
          message: "Payment was already recorded.",
          data: {
            payment: existingPayment,
            total_amount: (totalPaisa / 100).toFixed(2),
            paid_amount: (paidPaisa / 100).toFixed(2),
            remaining_balance: (remainingPaisa / 100).toFixed(2),
          },
        });
      }
    }

    // ----------------------------------------
    // 5. Validate sale status
    // ----------------------------------------

    if (sale.status !== "completed") {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(400).json({
        success: false,
        message: "Payments cannot be added to a cancelled sale.",
      });
    }

    // ----------------------------------------
    // 6. Calculate existing settlements
    // ----------------------------------------

    const settlementResult = await client.query(
      `
      SELECT
        COALESCE(
          (
            SELECT SUM(amount)
            FROM payments
            WHERE sale_id = $1 AND shop_id = $2
          ), 0
        ) AS paid_amount,

        COALESCE(
          (
            SELECT SUM(exchange_credit_amount)
            FROM sale_returns
            WHERE replacement_sale_id = $1
              AND shop_id = $2
              AND status = 'completed'
          ), 0
        ) AS exchange_credit_amount,

        COALESCE(
          (
            SELECT SUM(balance_adjusted_amount)
            FROM sale_returns
            WHERE sale_id = $1
              AND shop_id = $2
              AND status = 'completed'
          ), 0
        ) AS balance_adjusted_amount
      `,
      [saleId, shopId],
    );

    const settlement = settlementResult.rows[0];

    const totalPaisa = Math.round(Number(sale.total_amount) * 100);

    const paidPaisa = Math.round(Number(settlement.paid_amount) * 100);

    const exchangeCreditPaisa = Math.round(
      Number(settlement.exchange_credit_amount) * 100,
    );

    const adjustedBalancePaisa = Math.round(
      Number(settlement.balance_adjusted_amount) * 100,
    );

    const remainingPaisa =
      totalPaisa - paidPaisa - exchangeCreditPaisa - adjustedBalancePaisa;

    // ----------------------------------------
    // 7. Check remaining balance
    // ----------------------------------------

    if (remainingPaisa <= 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(400).json({
        success: false,
        message: "This sale has no remaining balance.",
        remaining_balance: (remainingPaisa / 100).toFixed(2),
      });
    }

    if (paymentPaisa > remainingPaisa) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(400).json({
        success: false,
        message: "Payment exceeds the remaining balance.",
        remaining_balance: (remainingPaisa / 100).toFixed(2),
      });
    }

    // ----------------------------------------
    // 8. Insert payment
    // ----------------------------------------

    const paymentResult = await client.query(
      `
      INSERT INTO payments (
        shop_id,
        sale_id,
        amount,
        payment_method,
        payment_date,
        reference_number,
        notes,
        client_request_id
      )
      VALUES (
        $1, $2, $3, $4, LEAST($8::timestamptz, NOW()), $5, $6, $7
      )
      RETURNING *
      `,
      [
        shopId,
        saleId,
        (paymentPaisa / 100).toFixed(2),
        payment_method,
        cleanReference,
        cleanNotes,
        client_request_id || null,
        parseClientDate(payment_date),
      ],
    );

    const newPaidPaisa = paidPaisa + paymentPaisa;

    const newRemainingPaisa =
      totalPaisa - newPaidPaisa - exchangeCreditPaisa - adjustedBalancePaisa;

    // ----------------------------------------
    // 9. Commit transaction
    // ----------------------------------------

    await client.query("COMMIT");
    transactionStarted = false;

    // ----------------------------------------
    // 10. Return response
    // ----------------------------------------

    return res.status(201).json({
      success: true,
      message: "Payment recorded successfully.",
      data: {
        payment: paymentResult.rows[0],
        total_amount: (totalPaisa / 100).toFixed(2),
        paid_amount: (newPaidPaisa / 100).toFixed(2),
        remaining_balance: (newRemainingPaisa / 100).toFixed(2),
      },
    });
  } catch (error: any) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Payment rollback error:", rollbackError);
      }
    }

    // Handle a duplicate request ID that races with
    // another transaction (including another sale).
    if (error?.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "This payment request has already been processed. Please retry using the same request ID.",
      });
    }

    console.error("Add sale payment error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to record payment.",
    });
  } finally {
    client.release();
  }
};
