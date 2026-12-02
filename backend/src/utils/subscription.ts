import type { PoolClient } from "pg";

export async function createTrialSubscription(
  client: PoolClient,
  shopId: string,
) {
  // Find the Shop-Manage Business plan.
  const planResult = await client.query(
    `
    SELECT id, trial_days
    FROM subscription_plans
    WHERE name = $1
    LIMIT 1
    `,
    ["Shop-Manage Business"],
  );

  if (planResult.rows.length === 0) {
    throw new Error("Shop-Manage Business subscription plan not found.");
  }

  const plan = planResult.rows[0];

  if (
    !Number.isInteger(Number(plan.trial_days)) ||
    Number(plan.trial_days) <= 0
  ) {
    throw new Error("The subscription plan has an invalid trial duration.");
  }

  // Create the shop's trial subscription.
  const subscriptionResult = await client.query(
    `
    INSERT INTO subscriptions (
      shop_id,
      plan_id,
      status,
      trial_starts_at,
      trial_ends_at
    )
    VALUES (
      $1,
      $2,
      'trialing',
      NOW(),
      NOW() + ($3 * INTERVAL '1 day')
    )
    RETURNING *
    `,
    [shopId, plan.id, Number(plan.trial_days)],
  );

  return subscriptionResult.rows[0];
}
