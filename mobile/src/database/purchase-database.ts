import { randomUUID } from "expo-crypto";

import { db, generateNextModelNumber, getShop } from "@/database/database";

import { Product } from "@/database/product-database";

export type PurchaseItemInput = {
  product_id: string;
  quantity: number;
  unit_purchase_price_paisa: number;
  supplier_id: string;
};

export type CreatePurchaseInput = {
  purchase_date: string;
  transport_cost_paisa: number;
  other_cost_paisa: number;
  notes?: string;
  items: PurchaseItemInput[];
};

function addToSyncQueue(entityType: string, entityId: string) {
  db.runSync(
    `INSERT INTO sync_queue (
      id, entity_type, entity_id, operation
    )
    VALUES (?, ?, ?, 'upsert')
    ON CONFLICT(entity_type, entity_id)
    DO UPDATE SET
      operation = 'upsert',
      created_at = CURRENT_TIMESTAMP,
      last_error = NULL;`,
    [randomUUID(), entityType, entityId],
  );
}

export function createPurchase(input: CreatePurchaseInput) {
  const shop = getShop();

  if (!shop) {
    throw new Error("No shop is registered.");
  }

  if (input.items.length === 0) {
    throw new Error("Add at least one product.");
  }

  if (input.transport_cost_paisa < 0 || input.other_cost_paisa < 0) {
    throw new Error("Purchase expenses cannot be negative.");
  }

  for (const item of input.items) {
    if (
      !Number.isInteger(item.quantity) ||
      item.quantity <= 0 ||
      !Number.isInteger(item.unit_purchase_price_paisa) ||
      item.unit_purchase_price_paisa < 0
    ) {
      throw new Error("Invalid product quantity or purchase price.");
    }

    const supplier = db.getFirstSync<{ id: string }>(
      `SELECT id
   FROM suppliers
   WHERE id = ? AND shop_id = ?;`,
      [item.supplier_id, shop.id],
    );

    if (!supplier) {
      throw new Error("One of the selected suppliers is unavailable.");
    }

    const product = db.getFirstSync<Product>(
      `SELECT * FROM products
       WHERE id = ? AND shop_id = ? AND is_active = 1;`,
      [item.product_id, shop.id],
    );

    if (!product) {
      throw new Error("One of the selected products is unavailable.");
    }
  }

  const subtotal = input.items.reduce(
    (total, item) => total + item.quantity * item.unit_purchase_price_paisa,
    0,
  );

  const extraCosts = input.transport_cost_paisa + input.other_cost_paisa;

  const totalAmount = subtotal + extraCosts;

  const purchaseCount = db.getFirstSync<{ total: number }>(
    `SELECT COUNT(*) AS total
     FROM purchases
     WHERE shop_id = ?;`,
    [shop.id],
  );

  const purchaseNumber = `PUR-${String(
    (purchaseCount?.total ?? 0) + 1,
  ).padStart(4, "0")}`;

  const purchaseId = randomUUID();

  // Reserve model numbers before saving the purchase.
  // A failed purchase may leave a harmless gap in numbering.
  const modelNumbers = input.items.map((item) =>
    Array.from({ length: item.quantity }, () => generateNextModelNumber()),
  );

  db.withTransactionSync(() => {
    db.runSync(
      `INSERT INTO purchases (
        id,
        shop_id,
        purchase_number,
        purchase_date,
        subtotal_paisa,
        transport_cost_paisa,
        other_cost_paisa,
        total_amount_paisa,
        notes,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'received');`,
      [
        purchaseId,
        shop.id,
        purchaseNumber,
        input.purchase_date,
        subtotal,
        input.transport_cost_paisa,
        input.other_cost_paisa,
        totalAmount,
        input.notes?.trim() || null,
      ],
    );

    let allocatedSoFar = 0;

    input.items.forEach((item, index) => {
      const lineSubtotal = item.quantity * item.unit_purchase_price_paisa;

      // Allocate all extra costs proportionally.
      // The last item receives any rounding remainder.
      const allocatedExtraCost =
        index === input.items.length - 1
          ? extraCosts - allocatedSoFar
          : subtotal > 0
            ? Math.round((extraCosts * lineSubtotal) / subtotal)
            : 0;

      allocatedSoFar += allocatedExtraCost;

      const landedUnitCost = Math.round(
        (lineSubtotal + allocatedExtraCost) / item.quantity,
      );

      const purchaseItemId = randomUUID();

      db.runSync(
        `INSERT INTO purchase_items (
    id,
    purchase_id,
    product_id,
    supplier_id,
    quantity,
    unit_purchase_price_paisa,
    allocated_extra_cost_paisa,
    landed_unit_cost_paisa,
    quantity_remaining
  )
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          purchaseItemId,
          purchaseId,
          item.product_id,
          item.supplier_id,
          item.quantity,
          item.unit_purchase_price_paisa,
          allocatedExtraCost,
          landedUnitCost,
          item.quantity,
        ],
      );
      addToSyncQueue("purchase_items", purchaseItemId);

      // Create one inventory record per furniture unit.
      for (const modelNumber of modelNumbers[index]) {
        const inventoryId = randomUUID();

        db.runSync(
          `INSERT INTO inventory_items (
            id,
            shop_id,
            product_id,
            purchase_item_id,
            model_number,
            cost_price_paisa,
            status
          )
          VALUES (?, ?, ?, ?, ?, ?, 'in_stock');`,
          [
            inventoryId,
            shop.id,
            item.product_id,
            purchaseItemId,
            modelNumber,
            landedUnitCost,
          ],
        );

        addToSyncQueue("inventory_items", inventoryId);
      }
    });

    addToSyncQueue("purchases", purchaseId);
  });

  return {
    id: purchaseId,
    purchase_number: purchaseNumber,
    subtotal_paisa: subtotal,
    total_amount_paisa: totalAmount,
  };
}

export type PurchaseRecord = {
  id: string;
  purchase_number: string;
  purchase_date: string;
  subtotal_paisa: number;
  transport_cost_paisa: number;
  other_cost_paisa: number;
  total_amount_paisa: number;
  notes: string | null;
  status: string;
  created_at: string;
  total_quantity: number;
  product_types: number;
};

export type PurchaseDetailItem = {
  purchase_item_id: string;
  product_id: string;
  product_name: string;
  quantity: number;

  unit_purchase_price_paisa: number;
  allocated_extra_cost_paisa: number;
  landed_unit_cost_paisa: number;
  quantity_remaining: number;
  inventory: {
    id: string;
    model_number: string;
    cost_price_paisa: number;
    status: string;
  }[];
};

export type PurchaseDetails = {
  purchase: PurchaseRecord;
  items: PurchaseDetailItem[];
};

// Get all purchases, with optional purchase number search.
export function getPurchases(search = "") {
  const shop = getShop();

  if (!shop) return [];

  return db.getAllSync<PurchaseRecord>(
    `SELECT
       purchases.id,
       purchases.purchase_number,
       purchases.purchase_date,
       purchases.subtotal_paisa,
       purchases.transport_cost_paisa,
       purchases.other_cost_paisa,
       purchases.total_amount_paisa,
       purchases.notes,
       purchases.status,
       purchases.created_at,
       COALESCE(SUM(purchase_items.quantity), 0) AS total_quantity,
       COUNT(DISTINCT purchase_items.product_id) AS product_types
     FROM purchases
     LEFT JOIN purchase_items
       ON purchases.id = purchase_items.purchase_id
     WHERE purchases.shop_id = ?
       AND purchases.purchase_number LIKE ?
     GROUP BY purchases.id
     ORDER BY purchases.created_at DESC;`,
    [shop.id, `%${search.trim()}%`],
  );
}

// Get one purchase with its products and generated inventory.
export function getPurchaseDetails(purchaseId: string): PurchaseDetails | null {
  const shop = getShop();

  if (!shop) return null;

  const purchase = db.getFirstSync<PurchaseRecord>(
    `SELECT
       purchases.id,
       purchases.purchase_number,
       purchases.purchase_date,
       purchases.subtotal_paisa,
       purchases.transport_cost_paisa,
       purchases.other_cost_paisa,
       purchases.total_amount_paisa,
       purchases.notes,
       purchases.status,
       purchases.created_at,
       COALESCE(SUM(purchase_items.quantity), 0) AS total_quantity,
       COUNT(DISTINCT purchase_items.product_id) AS product_types
     FROM purchases
     LEFT JOIN purchase_items
       ON purchases.id = purchase_items.purchase_id
     WHERE purchases.id = ?
       AND purchases.shop_id = ?
     GROUP BY purchases.id;`,
    [purchaseId, shop.id],
  );

  if (!purchase) return null;

  const purchaseItems = db.getAllSync<Omit<PurchaseDetailItem, "inventory">>(
    `SELECT
       purchase_items.id AS purchase_item_id,
       purchase_items.product_id,
       products.product_name,
       purchase_items.quantity,
       purchase_items.unit_purchase_price_paisa,
       purchase_items.allocated_extra_cost_paisa,
       purchase_items.landed_unit_cost_paisa,
       purchase_items.quantity_remaining
     FROM purchase_items
     INNER JOIN products
       ON purchase_items.product_id = products.id
     WHERE purchase_items.purchase_id = ?
     ORDER BY purchase_items.created_at ASC;`,
    [purchaseId],
  );

  const items: PurchaseDetailItem[] = purchaseItems.map((item) => {
    const inventory = db.getAllSync<PurchaseDetailItem["inventory"][number]>(
      `SELECT
         id,
         model_number,
         cost_price_paisa,
         status
       FROM inventory_items
       WHERE purchase_item_id = ?
         AND shop_id = ?
       ORDER BY model_number ASC;`,
      [item.purchase_item_id, shop.id],
    );

    return {
      ...item,
      inventory,
    };
  });

  return {
    purchase,
    items,
  };
}
