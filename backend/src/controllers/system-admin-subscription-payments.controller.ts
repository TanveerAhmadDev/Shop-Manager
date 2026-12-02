import type { Request, Response } from "express";
import { pool } from "../config/db.js";

// Get pending subscription payments for System Admin review.
export const getPendingSubscriptionPayments = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  try {
    const result = await pool.query(
      `
      SELECT
        payment.id AS payment_id,
        payment.amount,
        payment.payment_method,
        payment.transaction_reference,
        payment.payment_date,
        payment.period_start,
        payment.period_end,
        payment.status,
        payment.created_at,

        subscription.id AS subscription_id,
        subscription.status AS subscription_status,
        subscription.trial_ends_at,
        subscription.current_period_end,

        shop.id AS shop_id,
        shop.shop_name,
        shop.phone AS shop_phone,
        shop.email AS shop_email,

        owner.id AS owner_id,
        owner.full_name AS owner_name,
        owner.email AS owner_email,
        owner.phone AS owner_phone

      FROM subscription_payments payment

      INNER JOIN subscriptions subscription
        ON subscription.id = payment.subscription_id

      INNER JOIN shops shop
        ON shop.id = subscription.shop_id

      LEFT JOIN LATERAL (
        SELECT id, full_name, email, phone
        FROM users
        WHERE shop_id = shop.id
          AND role = 'owner'
        ORDER BY created_at ASC
        LIMIT 1
      ) owner ON TRUE

      WHERE payment.status = 'pending'

      ORDER BY payment.created_at ASC
      `,
    );

    res.status(200).json({
      success: true,
      message: "Pending subscription payments fetched successfully.",
      data: result.rows,
    });
  } catch (error) {
    console.error("Get pending subscription payments error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch pending subscription payments.",
    });
  }
};

// Confirm a pending subscription payment by System Admin.
export const confirmSubscriptionPayment = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const client = await pool.connect();

  try {
    const adminId = req.systemAdmin?.id;
    const paymentId = req.params.paymentId;

    if (!adminId) {
      res.status(401).json({
        success: false,
        message: "System Admin authentication required.",
      });
      return;
    }

    await client.query("BEGIN");

    // Find and lock the payment and its subscription.
    const paymentResult = await client.query(
      `
      SELECT
        payment.id,
        payment.status AS payment_status,
        subscription.id AS subscription_id,
        subscription.status AS subscription_status
      FROM subscription_payments payment
      INNER JOIN subscriptions subscription
        ON subscription.id = payment.subscription_id
      WHERE payment.id = $1
      FOR UPDATE OF payment, subscription
      `,
      [paymentId],
    );

    if (paymentResult.rows.length === 0) {
      await client.query("ROLLBACK");

      res.status(404).json({
        success: false,
        message: "Subscription payment not found.",
      });
      return;
    }

    const payment = paymentResult.rows[0];

    if (payment.payment_status !== "pending") {
      await client.query("ROLLBACK");

      res.status(409).json({
        success: false,
        message: "This payment has already been reviewed.",
      });
      return;
    }

    if (
      payment.subscription_status === "cancelled" ||
      payment.subscription_status === "suspended"
    ) {
      await client.query("ROLLBACK");

      res.status(409).json({
        success: false,
        message:
          "Cannot confirm payment for a cancelled or suspended subscription.",
      });
      return;
    }

    // Confirm payment and calculate its actual paid period.
    // The period starts at the latest of:
    // 1. Current time
    // 2. Trial end date
    // 3. Existing paid subscription end date
    const confirmedPayment = await client.query(
      `
      UPDATE subscription_payments payment
      SET
        period_start = GREATEST(
          NOW(),
          subscription.trial_ends_at,
          COALESCE(subscription.current_period_end, NOW())
        ),

        period_end = GREATEST(
          NOW(),
          subscription.trial_ends_at,
          COALESCE(subscription.current_period_end, NOW())
        ) + (plan.duration_days * INTERVAL '1 day'),

        status = 'confirmed',
        reviewed_by = $2,
        reviewed_at = NOW(),
        rejection_reason = NULL

      FROM subscriptions subscription
      INNER JOIN subscription_plans plan
        ON plan.id = subscription.plan_id

      WHERE payment.id = $1
        AND payment.subscription_id = subscription.id
        AND payment.status = 'pending'

      RETURNING
        payment.id,
        payment.amount,
        payment.payment_method,
        payment.transaction_reference,
        payment.period_start,
        payment.period_end,
        payment.status,
        payment.reviewed_at
      `,
      [paymentId, adminId],
    );

    if (confirmedPayment.rows.length === 0) {
      throw new Error("Payment confirmation failed.");
    }

    const confirmed = confirmedPayment.rows[0];

    // Activate the subscription and update its billing dates.
    await client.query(
      `
      UPDATE subscriptions
      SET
        status = 'active',
        current_period_start = $2,
        current_period_end = $3,
        updated_at = NOW()
      WHERE id = $1
      `,
      [payment.subscription_id, confirmed.period_start, confirmed.period_end],
    );

    await client.query("COMMIT");

    res.status(200).json({
      success: true,
      message: "Subscription payment confirmed successfully.",
      data: confirmed,
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Confirm subscription payment error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to confirm subscription payment.",
    });
  } finally {
    client.release();
  }
};

// Reject a pending subscription payment by System Admin.
export const rejectSubscriptionPayment = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const client = await pool.connect();

  try {
    const adminId = req.systemAdmin?.id;
    const paymentId = req.params.paymentId;

    const { rejection_reason } = req.body;

    // Check System Admin authentication.
    if (!adminId) {
      res.status(401).json({
        success: false,
        message: "System Admin authentication required.",
      });
      return;
    }

    // Validate rejection reason.
    if (typeof rejection_reason !== "string" || !rejection_reason.trim()) {
      res.status(400).json({
        success: false,
        message: "Rejection reason is required.",
      });
      return;
    }

    if (rejection_reason.trim().length > 500) {
      res.status(400).json({
        success: false,
        message: "Rejection reason cannot exceed 500 characters.",
      });
      return;
    }

    await client.query("BEGIN");

    // Find and lock the payment.
    const paymentResult = await client.query(
      `
      SELECT id, status
      FROM subscription_payments
      WHERE id = $1
      FOR UPDATE
      `,
      [paymentId],
    );

    if (paymentResult.rows.length === 0) {
      await client.query("ROLLBACK");

      res.status(404).json({
        success: false,
        message: "Subscription payment not found.",
      });
      return;
    }

    // Only pending payments can be rejected.
    if (paymentResult.rows[0].status !== "pending") {
      await client.query("ROLLBACK");

      res.status(409).json({
        success: false,
        message: "This payment has already been reviewed.",
      });
      return;
    }

    // Save rejection details.
    const result = await client.query(
      `
      UPDATE subscription_payments
      SET
        status = 'rejected',
        reviewed_by = $2,
        reviewed_at = NOW(),
        rejection_reason = $3
      WHERE id = $1
      RETURNING
        id,
        amount,
        payment_method,
        transaction_reference,
        status,
        rejection_reason,
        reviewed_at
      `,
      [paymentId, adminId, rejection_reason.trim()],
    );

    await client.query("COMMIT");

    res.status(200).json({
      success: true,
      message: "Subscription payment rejected successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Reject subscription payment error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to reject subscription payment.",
    });
  } finally {
    client.release();
  }
};
