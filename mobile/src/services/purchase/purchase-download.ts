import { db, getShop } from "@/database/database";
import { API_URL, getToken } from "@/services/auth";

// Cloud purchase list response
type CloudPurchase = {
  id: string;
  purchase_number: string;
};

// Cloud inventory record
type CloudInventoryItem = {
  id: string;
  purchase_item_id: string;
  model_number: string;
  cost_price: number | string;
  status: string;
  created_at: string;
};

// Cloud purchase item
type CloudPurchaseItem = {
  purchase_item_id: string;
  product_id: string;
  supplier_id: string | null;
  quantity: number;
  unit_purchase_price: number | string;
  allocated_extra_cost: number | string;
  landed_unit_cost: number | string;
  quantity_remaining?: number;
  inventory: CloudInventoryItem[];
};

// Cloud purchase details
type CloudPurchaseDetails = {
  purchase: {
    id: string;
    shop_id: string;
    supplier_id: string | null;
    purchase_number: string;
    purchase_date: string;
    subtotal: number | string;
    transport_cost: number | string;
    other_cost: number | string;
    total_amount: number | string;
    notes: string | null;
    status: string;
    created_at: string;
    updated_at?: string;
  };
  items: CloudPurchaseItem[];
};

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data: T;
  pagination?: {
    total_pages: number;
  };
};

// Convert cloud rupees into SQLite paisa.
function toPaisa(value: number | string): number {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    throw new Error("Invalid monetary value received from server.");
  }

  return Math.round(amount * 100);
}

// Check whether a local record has pending changes.
function hasPendingChange(entityType: string, entityId: string): boolean {
  const result = db.getFirstSync<{ id: string }>(
    `SELECT id
     FROM sync_queue
     WHERE entity_type = ?
       AND entity_id = ?
     LIMIT 1;`,
    [entityType, entityId],
  );

  return Boolean(result);
}

// Request authenticated cloud data.
async function apiGet<T>(path: string): Promise<T> {
  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const response = await fetch(`${API_URL}${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
  });

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || `Request failed: ${response.status}`);
  }

  return result as T;
}

// Download one purchase and its related records.
function savePurchaseLocally(details: CloudPurchaseDetails): boolean {
  const purchase = details.purchase;

  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  // Skip the purchase if it has unsynced local changes.
  // Skip the purchase if it has unsynced local changes.
  if (hasPendingChange("purchases", purchase.id)) {
    console.log("Skipping pending purchase:", purchase.purchase_number);
    return false;
  }

  // Check whether this purchase number already exists locally.
  const existingPurchase = db.getFirstSync<{
    id: string;
    sync_status: string;
  }>(
    `SELECT id, sync_status
   FROM purchases
   WHERE shop_id = ?
     AND purchase_number = ?
   LIMIT 1;`,
    [shop.id, purchase.purchase_number],
  );

  // Prevent a duplicate purchase-number crash.
  if (existingPurchase && existingPurchase.id !== purchase.id) {
    console.warn("PURCHASE ID CONFLICT:", {
      purchaseNumber: purchase.purchase_number,
      cloudId: purchase.id,
      localId: existingPurchase.id,
      localSyncStatus: existingPurchase.sync_status,
    });

    return false;
  }

  db.withTransactionSync(() => {
    // Save purchase header.
    db.runSync(
      `INSERT INTO purchases (
        id,
        shop_id,
        supplier_id,
        purchase_number,
        purchase_date,
        subtotal_paisa,
        transport_cost_paisa,
        other_cost_paisa,
        total_amount_paisa,
        notes,
        status,
        created_at,
        updated_at,
        sync_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')
      ON CONFLICT(id) DO UPDATE SET
        supplier_id = excluded.supplier_id,
        purchase_number = excluded.purchase_number,
        purchase_date = excluded.purchase_date,
        subtotal_paisa = excluded.subtotal_paisa,
        transport_cost_paisa = excluded.transport_cost_paisa,
        other_cost_paisa = excluded.other_cost_paisa,
        total_amount_paisa = excluded.total_amount_paisa,
        notes = excluded.notes,
        status = excluded.status,
        updated_at = excluded.updated_at,
        sync_status = 'synced'
      WHERE NOT EXISTS (
        SELECT 1 FROM sync_queue
        WHERE entity_type = 'purchases'
          AND entity_id = excluded.id
      );`,
      [
        purchase.id,
        shop.id,
        purchase.supplier_id ?? null,
        purchase.purchase_number,
        purchase.purchase_date,
        toPaisa(purchase.subtotal),
        toPaisa(purchase.transport_cost),
        toPaisa(purchase.other_cost),
        toPaisa(purchase.total_amount),
        purchase.notes ?? null,
        purchase.status,
        purchase.created_at,
        purchase.updated_at ?? purchase.created_at,
      ],
    );

    for (const item of details.items) {
      // Skip locally modified purchase items.
      if (hasPendingChange("purchase_items", item.purchase_item_id)) {
        continue;
      }

      db.runSync(
        `INSERT INTO purchase_items (
          id,
          purchase_id,
          product_id,
          quantity,
          unit_purchase_price_paisa,
          allocated_extra_cost_paisa,
          landed_unit_cost_paisa,
          quantity_remaining,
          supplier_id,
          created_at,
          sync_status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')
        ON CONFLICT(id) DO UPDATE SET
          quantity = excluded.quantity,
          unit_purchase_price_paisa = excluded.unit_purchase_price_paisa,
          allocated_extra_cost_paisa = excluded.allocated_extra_cost_paisa,
          landed_unit_cost_paisa = excluded.landed_unit_cost_paisa,
          quantity_remaining = excluded.quantity_remaining,
          supplier_id = excluded.supplier_id,
          sync_status = 'synced'
        WHERE NOT EXISTS (
          SELECT 1 FROM sync_queue
          WHERE entity_type = 'purchase_items'
            AND entity_id = excluded.id
        );`,
        [
          item.purchase_item_id,
          purchase.id,
          item.product_id,
          item.quantity,
          toPaisa(item.unit_purchase_price),
          toPaisa(item.allocated_extra_cost),
          toPaisa(item.landed_unit_cost),
          item.quantity_remaining ?? item.quantity,
          item.supplier_id ?? null,
          purchase.created_at,
        ],
      );

      for (const inventory of item.inventory ?? []) {
        // Preserve locally modified inventory records.
        if (hasPendingChange("inventory_items", inventory.id)) {
          continue;
        }

        db.runSync(
          `INSERT INTO inventory_items (
            id,
            shop_id,
            product_id,
            purchase_item_id,
            model_number,
            cost_price_paisa,
            status,
            created_at,
            updated_at,
            sync_status
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')
          ON CONFLICT(id) DO UPDATE SET
            product_id = excluded.product_id,
            purchase_item_id = excluded.purchase_item_id,
            model_number = excluded.model_number,
            cost_price_paisa = excluded.cost_price_paisa,
            status = excluded.status,
            updated_at = excluded.updated_at,
            sync_status = 'synced'
          WHERE NOT EXISTS (
            SELECT 1 FROM sync_queue
            WHERE entity_type = 'inventory_items'
              AND entity_id = excluded.id
          );`,
          [
            inventory.id,
            shop.id,
            item.product_id,
            item.purchase_item_id,
            inventory.model_number,
            toPaisa(inventory.cost_price),
            inventory.status,
            inventory.created_at,
            inventory.created_at,
          ],
        );
      }
    }
  });

  return true;
}

// Download all cloud purchases.
export async function downloadPurchases() {
  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  let page = 1;
  let totalPages = 1;

  let downloaded = 0;
  let skipped = 0;

  do {
    const response = await apiGet<ApiResponse<CloudPurchase[]>>(
      `/purchases?page=${page}&limit=100`,
    );

    totalPages = response.pagination?.total_pages ?? 1;

    for (const purchase of response.data) {
      const detailsResponse = await apiGet<ApiResponse<CloudPurchaseDetails>>(
        `/purchases/${purchase.id}`,
      );

      const saved = savePurchaseLocally(detailsResponse.data);

      if (saved) {
        downloaded++;
      } else {
        skipped++;
      }
    }

    page++;
  } while (page <= totalPages);

  return {
    success: true,
    downloaded,
    skipped,
  };
}
