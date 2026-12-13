import { API_URL, getToken } from "@/services/auth";

export type ReturnItemCondition = "good" | "damaged" | "needs_repair";

export type ReturnPaymentMethod =
  | "cash"
  | "bank"
  | "easypaisa"
  | "jazzcash"
  | "other";

export type SaleReturnDetailItem = {
  id: string;
  product_name: string;
  model_number: string | null;
  return_amount: number | string;
  inventory_status: string;
  status: string;
  condition: ReturnItemCondition | null;
  inspected_at: string | null;
};

export type SaleReturnRefund = {
  id: string;
  amount: number | string;
  payment_method: string;
  refund_date: string;
  reference_number: string | null;
};

export type SaleReturnDetails = {
  id: string;
  return_number: string;
  return_type: "refund" | "exchange";
  status: string;
  return_date: string;
  reason: string | null;

  return_total: number | string;
  refund_preview: number | string;
  refund_amount: number | string;
  balance_adjustment_preview: number | string;
  balance_adjusted_amount: number | string;
  refund_preview_can_complete: boolean;

  original_sale: {
    id: string;
    sale_number: string;
    sale_date: string;
    total_amount: number | string;
  };

  customer: {
    name: string | null;
    phone: string | null;
  } | null;

  items: SaleReturnDetailItem[];

  refunds: {
    records: SaleReturnRefund[];
  };
};

async function returnRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found. Please log in again.");
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
      ...options.headers,
    },
  });

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Something went wrong.");
  }

  return result.data as T;
}

export async function getSaleReturnDetails(
  returnId: string,
): Promise<SaleReturnDetails> {
  return returnRequest<SaleReturnDetails>(`/sales/returns/${returnId}`);
}

export async function inspectSaleReturn(
  returnId: string,
  items: {
    return_item_id: string;
    condition: ReturnItemCondition;
  }[],
): Promise<void> {
  await returnRequest(`/sales/returns/${returnId}/inspect`, {
    method: "PATCH",
    body: JSON.stringify({ items }),
  });
}

export async function completeSaleReturn(
  returnId: string,
  data: {
    refund_amount: number;
    payment_method: ReturnPaymentMethod;
  },
): Promise<void> {
  await returnRequest(`/sales/returns/${returnId}/complete`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export type CloudReturnSaleItem = {
  id: string;
  type: "individual" | "bulk";
  inventory_item_id: string | null;
  model_number: string | null;
  product_name: string;
  quantity: number;
  unit_sale_price: number | string;
  unit_cost_price: number | string;
  has_return_request: boolean;
};

export type CloudReturnSale = {
  id: string;
  sale_number: string;
  sale_date: string;
  status: string;
  total_amount: number | string;
  customer_name: string | null;
  phone: string | null;
  remaining_balance: number | string;
};

export type CloudReturnSaleDetails = {
  sale: CloudReturnSale;
  items: CloudReturnSaleItem[];
};

export async function getCloudSaleForReturn(
  cloudSaleId: string,
): Promise<CloudReturnSaleDetails> {
  if (!cloudSaleId) {
    throw new Error("Cloud sale ID is missing.");
  }

  return returnRequest<CloudReturnSaleDetails>(`/sales/${cloudSaleId}`);
}

export async function createCloudSaleReturn(data: {
  cloudSaleId: string;
  returnType: "refund" | "exchange";
  reason?: string;
  saleItemIds: string[];
}): Promise<{
  id: string;
  return_number: string;
  return_type: "refund" | "exchange";
  reason: string | null;
  status: string;
}> {
  if (!data.saleItemIds.length) {
    throw new Error("Select at least one item to return.");
  }

  return returnRequest(`/sales/${data.cloudSaleId}/returns`, {
    method: "POST",
    body: JSON.stringify({
      return_type: data.returnType,
      reason: data.reason?.trim() || undefined,
      items: data.saleItemIds.map((id) => ({
        sale_item_id: id,
      })),
    }),
  });
}
