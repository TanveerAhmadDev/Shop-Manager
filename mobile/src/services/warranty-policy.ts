import { API_URL, getToken } from "@/services/auth";

export type WarrantyPolicy = {
  id: string;
  shop_id: string;
  name: string;
  duration_value: number | null;
  duration_unit: "days" | "months" | "years" | null;
  coverage: string | null;
  exclusions: string | null;
  terms: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type WarrantyPoliciesResponse = {
  success: boolean;
  message: string;
  data: WarrantyPolicy[];
};

type WarrantyPolicyResponse = {
  success: boolean;
  message: string;
  data: WarrantyPolicy;
};

// Get all warranty policies for the authenticated shop
export async function getWarrantyPolicies(): Promise<WarrantyPolicy[]> {
  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const response = await fetch(`${API_URL}/warranty-policies`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
  });

  const result: WarrantyPoliciesResponse = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Could not retrieve warranty policies.");
  }

  return result.data;
}

// Create a new warranty policy
export async function createWarrantyPolicy(data: {
  name: string;
  duration_value: number | null;
  duration_unit: "days" | "months" | "years" | null;
  coverage: string | null;
  exclusions: string | null;
  terms: string | null;
}): Promise<WarrantyPolicy> {
  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const response = await fetch(`${API_URL}/warranty-policies`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
    body: JSON.stringify(data),
  });

  const result: WarrantyPolicyResponse = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Could not save warranty policy.");
  }

  return result.data;
}
