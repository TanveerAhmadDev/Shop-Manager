import { pool } from "../config/db.js";

export const GRACE_PERIOD_DAYS = 3;

export type SubscriptionAccess =
  | { allowed: true; subscription: SubscriptionRow }
  | {
      allowed: false;
      code: string;
      message: string;
      subscription: SubscriptionRow | null;
    };

export interface SubscriptionRow {
  id: string;
  status: string;
  access_expires_at: Date;
  has_eligible_pending_payment: boolean;
}

// Decide whether a shop may use the paid features right now.
export async function getSubscriptionAccess(
  shopId: string,
): Promise<SubscriptionAccess> {
  const result = await pool.query<SubscriptionRow>(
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

  const subscription = result.rows[0];

  if (!subscription) {
    return {
      allowed: false,
      code: "SUBSCRIPTION_REQUIRED",
      message: "Your shop does not have a subscription.",
      subscription: null,
    };
  }

  // Suspended, cancelled, and explicitly expired subscriptions
  // must not access business features.
  if (["suspended", "cancelled", "expired"].includes(subscription.status)) {
    return {
      allowed: false,
      code: "SUBSCRIPTION_BLOCKED",
      message: "Your subscription is not active. Please contact support.",
      subscription,
    };
  }

  const now = Date.now();
  const expiryTime = new Date(subscription.access_expires_at).getTime();

  // Normal access while the trial or paid period is valid.
  if (now <= expiryTime) {
    return { allowed: true, subscription };
  }

  // Grace access is available only when payment was submitted
  // before the original expiry date and is still pending.
  const gracePeriodEnd = expiryTime + GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000;

  if (subscription.has_eligible_pending_payment && now <= gracePeriodEnd) {
    return { allowed: true, subscription };
  }

  return {
    allowed: false,
    code: "SUBSCRIPTION_EXPIRED",
    message:
      "Your subscription has expired. Please renew your subscription to continue.",
    subscription,
  };
}
