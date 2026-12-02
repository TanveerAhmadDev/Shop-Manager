import type { Request, Response, NextFunction } from "express";

import { pool } from "../config/db.js";

const GRACE_PERIOD_DAYS = 3;

export const requireActiveSubscription = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const shopId = req.user?.shopId;

    if (!shopId) {
      res.status(401).json({
        success: false,
        message: "Shop information is missing.",
      });
      return;
    }

    // Get the shop's subscription and check for a pending
    // payment submitted before the subscription expired.
    const result = await pool.query(
      `SELECT
         s.id,
         s.status,
         COALESCE(
           s.current_period_end,
           s.trial_ends_at
         ) AS access_expires_at,

         EXISTS (
           SELECT 1
           FROM subscription_payments sp
           WHERE sp.subscription_id = s.id
             AND sp.status = 'pending'
             AND sp.created_at <= COALESCE(
               s.current_period_end,
               s.trial_ends_at
             )
         ) AS has_eligible_pending_payment

       FROM subscriptions s
       WHERE s.shop_id = $1
       LIMIT 1`,
      [shopId],
    );

    if (result.rows.length === 0) {
      res.status(403).json({
        success: false,
        code: "SUBSCRIPTION_REQUIRED",
        message: "Your shop does not have a subscription.",
      });
      return;
    }

    const subscription = result.rows[0];

    // Suspended, cancelled, and explicitly expired subscriptions
    // must not access business features.
    if (["suspended", "cancelled", "expired"].includes(subscription.status)) {
      res.status(403).json({
        success: false,
        code: "SUBSCRIPTION_BLOCKED",
        message: "Your subscription is not active. Please contact support.",
      });
      return;
    }

    const now = Date.now();
    const expiryTime = new Date(subscription.access_expires_at).getTime();

    // Normal access while the trial or paid period is valid.
    if (now <= expiryTime) {
      next();
      return;
    }

    // Grace access is available only when payment was submitted
    // before the original expiry date and is still pending.
    const gracePeriodEnd = expiryTime + GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000;

    if (subscription.has_eligible_pending_payment && now <= gracePeriodEnd) {
      next();
      return;
    }

    // Subscription expired and no eligible grace period remains.
    res.status(403).json({
      success: false,
      code: "SUBSCRIPTION_EXPIRED",
      message:
        "Your subscription has expired. Please renew your subscription to continue.",
    });
  } catch (error) {
    console.error("Subscription middleware error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to verify your subscription.",
    });
  }
};
