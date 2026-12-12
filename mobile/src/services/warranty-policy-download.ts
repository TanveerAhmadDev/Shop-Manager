import { getShop } from "@/database/database";
import { getWarrantyPolicies } from "@/services/warranty-policy";
import { saveLocalWarrantyPolicies } from "@/services/warranty-policy-local";

// Download warranty policies from backend and save locally.
export async function downloadWarrantyPolicies(): Promise<number> {
  const shop = getShop();

  if (!shop) {
    throw new Error("No active shop found.");
  }

  const policies = await getWarrantyPolicies();

  saveLocalWarrantyPolicies(shop.id, policies);

  return policies.length;
}
