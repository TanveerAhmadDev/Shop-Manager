import { db, getShop } from "@/database/database";
import { API_URL, getToken } from "@/services/auth";

// Inventory adjustment returned by the backend.
type CloudInventoryAdjustment = {
  adjustment_id: string;
  previous_status: string;
  new_status: string;
  reason: string;
  notes: string | null;
  created_at: string;

  inventory_id: string;
  model_number: string;

  product_id: string;
  product_name: string;

  adjusted_by_id: string | null;
  adjusted_by_name: string | null;
};

// API response structure.
type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data: T;
  pagination?: {
    total: number;
    page: number;
    limit: number;
    total_pages: number;
  };
};

// Check whether an adjustment has pending local changes.
function hasPendingChange(adjustmentId: string): boolean {
  const pendingQueue = db.getFirstSync<{ id: string }>(
    `SELECT id
     FROM sync_queue
     WHERE entity_type = 'inventory_adjustments'
       AND entity_id = ?
     LIMIT 1;`,
    [adjustmentId],
  );

  if (pendingQueue) {
    return true;
  }

  // Also protect records marked pending in SQLite.
  const localAdjustment = db.getFirstSync<{
    sync_status: string;
  }>(
    `SELECT sync_status
     FROM inventory_adjustments
     WHERE id = ?
     LIMIT 1;`,
    [adjustmentId],
  );

  return localAdjustment?.sync_status === "pending";
}

// Make an authenticated GET request.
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

// Save one adjustment record in SQLite.
function saveAdjustmentLocally(
  adjustment: CloudInventoryAdjustment,
  localShopId: number,
): boolean {
  // Preserve locally modified adjustments.
  if (hasPendingChange(adjustment.adjustment_id)) {
    return false;
  }

  // The inventory item must already exist because of the foreign key.
  const inventoryItem = db.getFirstSync<{ id: string }>(
    `SELECT id
     FROM inventory_items
     WHERE id = ?
       AND shop_id = ?
     LIMIT 1;`,
    [adjustment.inventory_id, localShopId],
  );

  if (!inventoryItem) {
    throw new Error(
      `Inventory item ${adjustment.model_number} is missing locally. Download purchases and inventory before downloading adjustments.`,
    );
  }

  db.runSync(
    `INSERT INTO inventory_adjustments (
      id,
      shop_id,
      inventory_item_id,
      previous_status,
      new_status,
      reason,
      notes,
      adjusted_by,
      created_at,
      sync_status
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')

    ON CONFLICT(id) DO UPDATE SET
      previous_status = excluded.previous_status,
      new_status = excluded.new_status,
      reason = excluded.reason,
      notes = excluded.notes,
      adjusted_by = excluded.adjusted_by,
      created_at = excluded.created_at,
      sync_status = 'synced'

    WHERE inventory_adjustments.sync_status != 'pending'
      AND NOT EXISTS (
        SELECT 1
        FROM sync_queue
        WHERE entity_type = 'inventory_adjustments'
          AND entity_id = excluded.id
      );`,
    [
      adjustment.adjustment_id,
      localShopId,
      adjustment.inventory_id,
      adjustment.previous_status,
      adjustment.new_status,
      adjustment.reason,
      adjustment.notes,
      adjustment.adjusted_by_id,
      adjustment.created_at,
    ],
  );

  return true;
}

// Download all inventory adjustment records from PostgreSQL.
export async function downloadInventoryAdjustments() {
  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  let page = 1;
  let totalPages = 1;

  let downloaded = 0;
  let skipped = 0;

  do {
    const response = await apiGet<ApiResponse<CloudInventoryAdjustment[]>>(
      `/inventory/adjustments?page=${page}&limit=100`,
    );

    totalPages = response.pagination?.total_pages ?? 1;

    // Save each adjustment without overwriting pending local changes.
    db.withTransactionSync(() => {
      for (const adjustment of response.data) {
        const saved = saveAdjustmentLocally(adjustment, shop.id);

        if (saved) {
          downloaded++;
        } else {
          skipped++;
        }
      }
    });

    page++;
  } while (page <= totalPages);

  return {
    success: true,
    downloaded,
    skipped,
  };
}
