import type { Request, Response, NextFunction } from "express";
import { pool } from "../config/db.js";

export const getMySubscription = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const shopId = req.user!.shopId;

    const result = await pool.query(
      `
      SELECT
        s.id AS subscription_id,
        s.shop_id,
        s.status,
        s.trial_starts_at,
        s.trial_ends_at,
        s.current_period_start,
        s.current_period_end,

        COALESCE(
          s.current_period_end,
          s.trial_ends_at
        ) AS access_expires_at,

        EXISTS (
          SELECT 1
          FROM subscription_payments payment
          WHERE payment.subscription_id = s.id
            AND payment.status = 'pending'
            AND COALESCE(
              s.current_period_end,
              s.trial_ends_at
            ) IS NOT NULL
            AND payment.created_at <= COALESCE(
              s.current_period_end,
              s.trial_ends_at
            )
        ) AS has_eligible_pending_payment,

        s.created_at,
        s.updated_at,

        sp.id AS plan_id,
        sp.name AS plan_name,
        sp.monthly_price,
        sp.duration_days,
        sp.trial_days,
        sp.device_limit,

        COALESCE(
          (
            SELECT JSONB_AGG(
              JSONB_BUILD_OBJECT(
                'id', payment.id,
                'amount', payment.amount,
                'payment_method', payment.payment_method,
                'transaction_reference', payment.transaction_reference,
                'payment_date', payment.payment_date,
                'period_start', payment.period_start,
                'period_end', payment.period_end,
                'status', payment.status
              )
              ORDER BY payment.created_at DESC
            )
            FROM subscription_payments payment
            WHERE payment.subscription_id = s.id
          ),
          '[]'::jsonb
        ) AS payments

      FROM subscriptions s

      INNER JOIN subscription_plans sp
        ON sp.id = s.plan_id

      WHERE s.shop_id = $1
      LIMIT 1;
      `,
      [shopId],
    );

    if (result.rows.length === 0) {
      res.status(404).json({
        success: false,
        code: "SUBSCRIPTION_REQUIRED",
        message: "Subscription not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Subscription fetched successfully.",
      data: {
        subscription: result.rows[0],
      },
    });
  } catch (error) {
    next(error);
  }
};
