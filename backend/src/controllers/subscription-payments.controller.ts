import type { Request, Response } from "express";
import { pool } from "../config/db.js";

const paymentMethods = ["jazzcash", "easypaisa", "bank_transfer"];

export const submitSubscriptionPayment = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const client = await pool.connect();

  let transactionStarted = false;

  try {
    // ----------------------------------------
    // 1. Validate request
    // ----------------------------------------

    const { payment_method, transaction_reference } = req.body;

    if (
      typeof payment_method !== "string" ||
      !paymentMethods.includes(payment_method)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid payment method.",
      });
      return;
    }

    if (
      typeof transaction_reference !== "string" ||
      !transaction_reference.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "Transaction reference is required.",
      });
      return;
    }

    const reference = transaction_reference.trim();

    if (reference.length > 150) {
      res.status(400).json({
        success: false,
        message: "Transaction reference cannot exceed 150 characters.",
      });
      return;
    }

    // ----------------------------------------
    // 2. Start transaction
    // ----------------------------------------

    await client.query("BEGIN");
    transactionStarted = true;

    const shopId = req.user!.shopId;

    // ----------------------------------------
    // 3. Find and lock subscription
    // ----------------------------------------

    const subscriptionResult = await client.query(
      `SELECT
         s.id AS subscription_id,
         s.status,
         s.trial_ends_at,
         s.current_period_end,
         sp.monthly_price,
         sp.duration_days
       FROM subscriptions s
       INNER JOIN subscription_plans sp
         ON sp.id = s.plan_id
       WHERE s.shop_id = $1
       FOR UPDATE OF s`,
      [shopId],
    );

    if (subscriptionResult.rows.length === 0) {
      throw new Error("SUBSCRIPTION_NOT_FOUND");
    }

    const subscription = subscriptionResult.rows[0];

    if (["cancelled", "suspended"].includes(subscription.status)) {
      throw new Error("SUBSCRIPTION_NOT_AVAILABLE");
    }

    // ----------------------------------------
    // 4. Prevent duplicate pending payments
    // ----------------------------------------

    const pendingResult = await client.query(
      `SELECT id
       FROM subscription_payments
       WHERE subscription_id = $1
         AND status = 'pending'
       LIMIT 1`,
      [subscription.subscription_id],
    );

    if (pendingResult.rows.length > 0) {
      throw new Error("PENDING_PAYMENT_EXISTS");
    }

    // ----------------------------------------
    // 5. Calculate billing period
    // ----------------------------------------

    // Preserve the free trial and any existing
    // paid subscription period.

    const periodResult = await client.query(
      `SELECT
         GREATEST(
           NOW(),
           $1::timestamptz,
           COALESCE($2::timestamptz, NOW())
         ) AS period_start`,
      [subscription.trial_ends_at, subscription.current_period_end],
    );

    const periodStart = periodResult.rows[0].period_start;

    const periodEndResult = await client.query(
      `SELECT
         $1::timestamptz +
         ($2::integer * INTERVAL '1 day') AS period_end`,
      [periodStart, subscription.duration_days],
    );

    const periodEnd = periodEndResult.rows[0].period_end;

    // ----------------------------------------
    // 6. Create pending payment
    // ----------------------------------------

    const paymentResult = await client.query(
      `INSERT INTO subscription_payments
         (
           subscription_id,
           amount,
           payment_method,
           transaction_reference,
           period_start,
           period_end,
           status
         )
       VALUES ($1, $2, $3, $4, $5, $6, 'pending')
       RETURNING
         id,
         amount,
         payment_method,
         transaction_reference,
         payment_date,
         period_start,
         period_end,
         status,
         created_at`,
      [
        subscription.subscription_id,
        subscription.monthly_price,
        payment_method,
        reference,
        periodStart,
        periodEnd,
      ],
    );

    const payment = paymentResult.rows[0];

    // ----------------------------------------
    // 7. Commit transaction
    // ----------------------------------------

    await client.query("COMMIT");
    transactionStarted = false;

    res.status(201).json({
      success: true,
      message:
        "Payment submitted successfully. Waiting for admin verification.",
      data: payment,
    });
  } catch (error: unknown) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Payment transaction rollback error:", rollbackError);
      }

      transactionStarted = false;
    }

    if (error instanceof Error) {
      const knownErrors: Record<string, { status: number; message: string }> = {
        SUBSCRIPTION_NOT_FOUND: {
          status: 404,
          message: "Subscription not found.",
        },

        SUBSCRIPTION_NOT_AVAILABLE: {
          status: 403,
          message: "Your subscription is suspended or cancelled.",
        },

        PENDING_PAYMENT_EXISTS: {
          status: 409,
          message: "You already have a payment waiting for verification.",
        },
      };

      const knownError = knownErrors[error.message];

      if (knownError) {
        res.status(knownError.status).json({
          success: false,
          message: knownError.message,
        });
        return;
      }
    }

    console.error("Submit subscription payment error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to submit subscription payment.",
    });
  } finally {
    client.release();
  }
};
