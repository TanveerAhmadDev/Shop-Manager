import { db } from "@/database/database";
import type { WarrantyPolicy } from "@/services/warranty-policy";

// Get all active warranty policies for the current shop.
export function getLocalWarrantyPolicies(shopId: number): WarrantyPolicy[] {
  const policies = db.getAllSync<WarrantyPolicy>(
    `SELECT *
     FROM warranty_policies
     WHERE shop_id = ?
       AND is_active = 1
     ORDER BY created_at DESC;`,
    [shopId],
  );

  return policies;
}

// Save downloaded warranty policies into SQLite.
export function saveLocalWarrantyPolicies(
  shopId: number,
  policies: WarrantyPolicy[],
): void {
  db.withTransactionSync(() => {
    for (const policy of policies) {
      db.runSync(
        `INSERT INTO warranty_policies (
          id,
          shop_id,
          name,
          duration_value,
          duration_unit,
          coverage,
          exclusions,
          terms,
          is_active,
          created_at,
          updated_at,
          sync_status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')
        ON CONFLICT(id)
        DO UPDATE SET
          name = excluded.name,
          duration_value = excluded.duration_value,
          duration_unit = excluded.duration_unit,
          coverage = excluded.coverage,
          exclusions = excluded.exclusions,
          terms = excluded.terms,
          is_active = excluded.is_active,
          updated_at = excluded.updated_at,
          sync_status = 'synced'
        WHERE warranty_policies.shop_id = excluded.shop_id;`,
        [
          policy.id,
          shopId,
          policy.name,
          policy.duration_value,
          policy.duration_unit,
          policy.coverage,
          policy.exclusions,
          policy.terms,
          policy.is_active ? 1 : 0,
          policy.created_at,
          policy.updated_at,
        ],
      );
    }
  });
}
