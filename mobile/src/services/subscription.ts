import { getMySubscription, type CloudSubscription } from "@/services/auth";

import {
  getLocalSubscription,
  saveLocalSubscription,
  type LocalSubscription,
} from "@/database/database";

const OFFLINE_GRACE_PERIOD_DAYS = 3;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

function calculateOfflineAccessUntil(
  accessExpiresAt: string | null,
): string | null {
  if (!accessExpiresAt) {
    return null;
  }

  const expiryTime = new Date(accessExpiresAt).getTime();

  if (Number.isNaN(expiryTime)) {
    return null;
  }

  return new Date(
    expiryTime + OFFLINE_GRACE_PERIOD_DAYS * MILLISECONDS_PER_DAY,
  ).toISOString();
}

/**
 * Fetch subscription from backend and save it locally.
 */
export async function refreshSubscriptionCache(): Promise<CloudSubscription> {
  const subscription = await getMySubscription();

  const accessExpiresAt =
    subscription.access_expires_at ??
    subscription.current_period_end ??
    subscription.trial_ends_at;

  const offlineAccessUntil = ["active", "expired"].includes(subscription.status)
    ? calculateOfflineAccessUntil(accessExpiresAt)
    : null;

  saveLocalSubscription({
    status: subscription.status,
    accessExpiresAt,
    hasEligiblePendingPayment: subscription.has_eligible_pending_payment,
    offlineAccessUntil,
  });

  return subscription;
}

/**
 * Read locally cached subscription.
 */
export function getCachedSubscription(): LocalSubscription | null {
  return getLocalSubscription();
}

/**
 * Check offline access for business operations.
 */

export function canUseAppOffline(): boolean {
  const subscription = getLocalSubscription();

  if (!subscription) {
    return false;
  }

  const now = Date.now();

  // Never allow suspended or cancelled subscriptions.
  if (
    subscription.status === "suspended" ||
    subscription.status === "cancelled"
  ) {
    return false;
  }

  // Active and trialing subscriptions use their actual expiry date.
  if (subscription.status === "active" || subscription.status === "trialing") {
    if (!subscription.access_expires_at) {
      return false;
    }

    const expiry = new Date(subscription.access_expires_at).getTime();

    return !Number.isNaN(expiry) && now <= expiry;
  }

  // Expired subscriptions can only use their offline grace period.
  if (subscription.status === "expired") {
    if (!subscription.offline_access_until) {
      return false;
    }

    const offlineDeadline = new Date(
      subscription.offline_access_until,
    ).getTime();

    return !Number.isNaN(offlineDeadline) && now <= offlineDeadline;
  }

  return false;
}
