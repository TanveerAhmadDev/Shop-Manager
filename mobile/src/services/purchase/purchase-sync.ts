import { db, getShop } from "@/database/database";
import { API_URL, getToken } from "@/services/auth";

// --------------------------------------------------
// Types
// --------------------------------------------------

type PendingPurchase = {
  id: string;
  entity_id: string;
};

type LocalPurchase = {
  id: string;
  purchase_number: string;
  purchase_date: string;
  transport_cost_paisa: number;
  other_cost_paisa: number;
  notes: string | null;
};

type LocalPurchaseItem = {
  id: string;
  product_id: string;
  supplier_id: string | null;
  quantity: number;
  unit_purchase_price_paisa: number;
};

type LocalSupplierCloudId = {
  id: string;
  cloud_id: string | null;
  sync_status: string;
};

type LocalInventoryItem = {
  id: string;
  model_number: string;
  status: string;
};

type SyncResult = {
  synced: number;
  failed: number;
  errors: string[];
};

// Convert paisa to rupees for the backend API.
const paisaToRupees = (paisa: number): number => {
  return Number((paisa / 100).toFixed(2));
};

// --------------------------------------------------
// Synchronize pending purchases
// --------------------------------------------------

export async function syncPurchases(): Promise<SyncResult> {
  const result: SyncResult = {
    synced: 0,
    failed: 0,
    errors: [],
  };

  const shop = getShop();

  if (!shop) {
    throw new Error("No shop is registered.");
  }

  const token = await getToken();

  if (!token) {
    throw new Error("Please log in before synchronizing purchases.");
  }

  // Get pending purchases in creation order.
  const pendingPurchases = db.getAllSync<PendingPurchase>(
    `
    SELECT
      sync_queue.id,
      sync_queue.entity_id
    FROM sync_queue
    INNER JOIN purchases
      ON purchases.id = sync_queue.entity_id
    WHERE sync_queue.entity_type = 'purchases'
      AND sync_queue.operation = 'upsert'
      AND purchases.shop_id = ?
    ORDER BY purchases.created_at ASC;
    `,
    [shop.id],
  );

  for (const queuedPurchase of pendingPurchases) {
    const purchaseId = queuedPurchase.entity_id;

    try {
      // 1. Get purchase header.
      const purchase = db.getFirstSync<LocalPurchase>(
        `
        SELECT
          id,
          purchase_number,
          purchase_date,
          transport_cost_paisa,
          other_cost_paisa,
          notes
        FROM purchases
        WHERE id = ?
          AND shop_id = ?;
        `,
        [purchaseId, shop.id],
      );

      if (!purchase) {
        throw new Error("Local purchase record was not found.");
      }

      // 2. Get purchase items.
      const purchaseItems = db.getAllSync<LocalPurchaseItem>(
        `
        SELECT
          id,
          product_id,
          supplier_id,
          quantity,
          unit_purchase_price_paisa
        FROM purchase_items
        WHERE purchase_id = ?
        ORDER BY created_at ASC;
        `,
        [purchaseId],
      );

      if (purchaseItems.length === 0) {
        throw new Error("Purchase has no purchase items.");
      }

      console.log("PURCHASE ITEMS FROM SQLITE:", purchaseItems);

      // 3. Get inventory belonging to each purchase item.
      // 3. Get inventory and resolve supplier cloud IDs.
      const items = purchaseItems.map((item) => {
        // Resolve the local supplier ID to its PostgreSQL cloud ID.
        let cloudSupplierId: string | null = null;

        console.log("SUPPLIER ID SYNC:", {
          localSupplierId: item.supplier_id,
          cloudSupplierId,
        });

        if (item.supplier_id) {
          const supplier = db.getFirstSync<LocalSupplierCloudId>(
            `
      SELECT id, cloud_id, sync_status
      FROM suppliers
      WHERE id = ?
        AND shop_id = ?;
      `,
            [item.supplier_id, shop.id],
          );

          if (!supplier) {
            throw new Error(`Supplier not found for purchase item ${item.id}.`);
          }

          if (!supplier.cloud_id) {
            throw new Error(
              `Supplier has not synchronized yet. Please synchronize suppliers before purchases.`,
            );
          }

          cloudSupplierId = supplier.cloud_id;
        }

        // Get inventory belonging to this purchase item.
        const inventory = db.getAllSync<LocalInventoryItem>(
          `
    SELECT
      id,
      model_number,
      status
    FROM inventory_items
    WHERE purchase_item_id = ?
    ORDER BY rowid ASC;
    `,
          [item.id],
        );

        if (inventory.length !== item.quantity) {
          throw new Error(
            `Inventory count does not match quantity for purchase item ${item.id}.`,
          );
        }

        return {
          id: item.id,
          product_id: item.product_id,

          // Send the PostgreSQL supplier UUID, not the local SQLite UUID.
          supplier_id: cloudSupplierId,

          quantity: item.quantity,
          unit_purchase_price: paisaToRupees(item.unit_purchase_price_paisa),

          // Preserve original SQLite inventory UUIDs and model numbers.
          inventory: inventory.map((inventoryItem) => ({
            id: inventoryItem.id,
            model_number: inventoryItem.model_number,
          })),
        };
      });

      // 4. Prepare the complete purchase payload.
      const payload = {
        id: purchase.id,
        purchase_number: purchase.purchase_number,
        purchase_date: purchase.purchase_date,
        transport_cost: paisaToRupees(purchase.transport_cost_paisa),
        other_cost: paisaToRupees(purchase.other_cost_paisa),
        notes: purchase.notes,
        items,
      };

      // 5. Upload the complete purchase.
      const response = await fetch(`${API_URL}/purchases`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "x-client-type": "mobile",
        },
        body: JSON.stringify(payload),
      });

      console.log("PURCHASE PAYLOAD:", JSON.stringify(payload, null, 2));

      const responseData = await response.json();

      if (!response.ok || !responseData.success) {
        throw new Error(
          responseData.message || "Purchase synchronization failed.",
        );
      }

      // 6. Remove only queue records handled by this upload.
      db.withTransactionSync(() => {
        // Mark the purchase as synchronized.
        db.runSync(
          `
          UPDATE purchases
          SET sync_status = 'synced'
          WHERE id = ?;
          `,
          [purchaseId],
        );

        // Remove the purchase queue entry.
        db.runSync(
          `
          DELETE FROM sync_queue
          WHERE entity_type = 'purchases'
            AND entity_id = ?;
          `,
          [purchaseId],
        );

        // Mark purchase items as synchronized.
        db.runSync(
          `
          UPDATE purchase_items
          SET sync_status = 'synced'
          WHERE purchase_id = ?;
          `,
          [purchaseId],
        );

        // Remove purchase-item queue entries.
        db.runSync(
          `
          DELETE FROM sync_queue
          WHERE entity_type = 'purchase_items'
            AND entity_id IN (
              SELECT id
              FROM purchase_items
              WHERE purchase_id = ?
            );
          `,
          [purchaseId],
        );

        // Only clear inventory queue entries when inventory is
        // still in_stock. Sold/damaged/returned inventory may have
        // changed offline and must remain pending for later sync.
        db.runSync(
          `
          UPDATE inventory_items
          SET sync_status = 'synced'
          WHERE purchase_item_id IN (
            SELECT id
            FROM purchase_items
            WHERE purchase_id = ?
          )
          AND status = 'in_stock';
          `,
          [purchaseId],
        );

        db.runSync(
          `
          DELETE FROM sync_queue
          WHERE entity_type = 'inventory_items'
            AND entity_id IN (
              SELECT id
              FROM inventory_items
              WHERE purchase_item_id IN (
                SELECT id
                FROM purchase_items
                WHERE purchase_id = ?
              )
              AND status = 'in_stock'
            );
          `,
          [purchaseId],
        );
      });

      result.synced++;
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unknown purchase synchronization error.";

      // Keep the queue record so it can be retried later.
      db.runSync(
        `
        UPDATE sync_queue
        SET
          attempts = attempts + 1,
          last_error = ?
        WHERE entity_type = 'purchases'
          AND entity_id = ?;
        `,
        [message, purchaseId],
      );

      result.failed++;
      result.errors.push(`${purchaseId}: ${message}`);
    }
  }

  return result;
}
