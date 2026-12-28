export interface PurchaseInventoryInput {
  id: string;
  model_number: string;
}

export interface PurchaseItemInput {
  id?: string;
  product_id: string;
  supplier_id?: string | null;
  quantity: number;
  unit_purchase_price: number;

  // Used by offline mobile synchronization.
  inventory?: PurchaseInventoryInput[];
}

export interface CreatePurchaseBody {
  // Used by offline mobile synchronization.
  id?: string;
  purchase_number?: string;

  // First model number that is free on the device.
  next_model_number?: number;

  purchase_date?: string;
  items: PurchaseItemInput[];
  transport_cost?: number;
  other_cost?: number;
  notes?: string;
}
