import * as Crypto from "expo-crypto";
import { db, getShop } from "@/database/database";

// Furniture selected for the sale
export type SaleInputItem = {
  inventoryItemId: string;
  unitSalePricePaisa: number;
};

// Sale information
export type SaveOfflineSaleInput = {
  customerId?: string | null;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  customerAddress?: string;

  items: SaleInputItem[];

  discountPaisa?: number;
  taxPaisa?: number;

  paymentAmountPaisa?: number;
  paymentMethod?: string;
  referenceNumber?: string;
  paymentNotes?: string;

  notes?: string;
};

export type SavedOfflineSale = {
  saleId: string;
  saleNumber: string;
  subtotalPaisa: number;
  discountPaisa: number;
  taxPaisa: number;
  totalAmountPaisa: number;
  paidAmountPaisa: number;
  remainingBalancePaisa: number;
  itemCount: number;
  syncStatus: string;
};

// Save a complete sale locally
export function saveOfflineSale(input: SaveOfflineSaleInput): SavedOfflineSale {
  const shop = getShop();

  if (!shop) {
    throw new Error("Shop not found on this device.");
  }

  if (!input.items || input.items.length === 0) {
    throw new Error("Please add at least one furniture item.");
  }

  // Prevent adding the same physical furniture item twice
  const inventoryIds = input.items.map((item) => item.inventoryItemId);

  if (new Set(inventoryIds).size !== inventoryIds.length) {
    throw new Error("Duplicate furniture items are not allowed.");
  }

  const discountPaisa = input.discountPaisa ?? 0;
  const taxPaisa = input.taxPaisa ?? 0;
  const paymentAmountPaisa = input.paymentAmountPaisa ?? 0;

  // Validate monetary values
  const moneyValues = [
    discountPaisa,
    taxPaisa,
    paymentAmountPaisa,
    ...input.items.map((item) => item.unitSalePricePaisa),
  ];

  for (const value of moneyValues) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error("Invalid sale amount.");
    }
  }

  const saleId = Crypto.randomUUID();

  // Local number is temporary until cloud synchronization
  const saleNumber = `OFF-${Crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  const saleDate = new Date().toISOString();

  let subtotalPaisa = 0;
  let actualTotalCostPaisa = 0;

  const inventoryItems: Array<{
    id: string;
    product_id: string;
    model_number: string;
    product_name: string;
    cost_price_paisa: number;
    unit_sale_price_paisa: number;
  }> = [];

  let customerName = input.customerName?.trim() || null;
  let customerPhone = input.customerPhone?.trim() || null;
  let customerEmail = input.customerEmail?.trim() || null;
  let customerAddress = input.customerAddress?.trim() || null;

  let savedCustomerId = input.customerId || null;

  db.withTransactionSync(() => {
    // Verify the selected customer belongs to this shop
    if (savedCustomerId) {
      const customer = db.getFirstSync<{
        id: string;
        name: string;
        phone: string | null;
        email: string | null;
        address: string | null;
      }>(
        `SELECT id, name, phone, email, address
         FROM customers
         WHERE id = ? AND shop_id = ?
         LIMIT 1;`,
        [savedCustomerId, shop.id],
      );

      if (!customer) {
        throw new Error("Selected customer was not found.");
      }

      customerName = customerName || customer.name;
      customerPhone = customerPhone || customer.phone;
      customerEmail = customerEmail || customer.email;
      customerAddress = customerAddress || customer.address;
    }

    // Verify each furniture item and calculate its cost
    for (const item of input.items) {
      const inventory = db.getFirstSync<{
        id: string;
        product_id: string;
        model_number: string;
        cost_price_paisa: number;
        status: string;
        product_name: string;
      }>(
        `SELECT
           i.id,
           i.product_id,
           i.model_number,
           i.cost_price_paisa,
           i.status,
           p.product_name
         FROM inventory_items i
         INNER JOIN products p ON p.id = i.product_id
         WHERE i.id = ?
           AND i.shop_id = ?
         LIMIT 1;`,
        [item.inventoryItemId, shop.id],
      );

      if (!inventory) {
        throw new Error(
          `Furniture item ${item.inventoryItemId} was not found.`,
        );
      }

      if (inventory.status !== "in_stock") {
        throw new Error(
          `Furniture ${inventory.model_number} is no longer available.`,
        );
      }

      subtotalPaisa += item.unitSalePricePaisa;
      actualTotalCostPaisa += inventory.cost_price_paisa;

      inventoryItems.push({
        id: inventory.id,
        product_id: inventory.product_id,
        model_number: inventory.model_number,
        product_name: inventory.product_name,
        cost_price_paisa: inventory.cost_price_paisa,
        unit_sale_price_paisa: item.unitSalePricePaisa,
      });
    }

    const totalAmountPaisa = subtotalPaisa - discountPaisa + taxPaisa;

    if (totalAmountPaisa < 0) {
      throw new Error("Discount cannot exceed the sale subtotal.");
    }

    if (paymentAmountPaisa > totalAmountPaisa) {
      throw new Error("Payment cannot exceed the sale total.");
    }

    const remainingBalancePaisa = totalAmountPaisa - paymentAmountPaisa;

    const actualGrossProfitPaisa = totalAmountPaisa - actualTotalCostPaisa;

    // Save the sale header
    db.runSync(
      `INSERT INTO sales (
        id,
        shop_id,
        customer_id,
        sale_number,
        local_sale_number,
        sale_date,
        customer_name,
        customer_phone,
        customer_email,
        customer_address,
        subtotal_paisa,
        discount_paisa,
        tax_paisa,
        total_amount_paisa,
        paid_amount_paisa,
        settled_amount_paisa,
        remaining_balance_paisa,
        actual_total_cost_paisa,
        actual_gross_profit_paisa,
        actual_profit_paisa,
        total_item_count,
        status,
        notes,
        sync_status
      )
            VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending'
      );`,
      [
        saleId,
        shop.id,
        savedCustomerId,
        saleNumber,
        saleNumber,
        saleDate,
        customerName,
        customerPhone,
        customerEmail,
        customerAddress,
        subtotalPaisa,
        discountPaisa,
        taxPaisa,
        totalAmountPaisa,
        paymentAmountPaisa,
        paymentAmountPaisa,
        remainingBalancePaisa,
        actualTotalCostPaisa,
        actualGrossProfitPaisa,
        actualGrossProfitPaisa,
        inventoryItems.length,
        "completed",
        input.notes?.trim() || null,
      ],
    );

    // Save individual sale items and update inventory
    for (const item of inventoryItems) {
      db.runSync(
        `INSERT INTO sale_items (
          id,
          sale_id,
          inventory_item_id,
          model_number,
          product_name,
          type,
          quantity,
          unit_sale_price_paisa,
          unit_cost_price_paisa,
          sync_status
        )
        VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, 'pending');`,
        [
          Crypto.randomUUID(),
          saleId,
          item.id,
          item.model_number,
          item.product_name,
          "furniture",
          item.unit_sale_price_paisa,
          item.cost_price_paisa,
        ],
      );

      // Mark the physical furniture item as sold
      const updateResult = db.runSync(
        `UPDATE inventory_items
         SET status = 'sold',
             updated_at = CURRENT_TIMESTAMP,
             sync_status = 'pending'
         WHERE id = ?
           AND shop_id = ?
           AND status = 'in_stock';`,
        [item.id, shop.id],
      );

      if (updateResult.changes !== 1) {
        throw new Error(`Could not update inventory for ${item.model_number}.`);
      }

      // Record the local inventory status history
      db.runSync(
        `INSERT INTO inventory_adjustments (
          id,
          shop_id,
          inventory_item_id,
          previous_status,
          new_status,
          reason,
          notes,
          sync_status
        )
        VALUES (?, ?, ?, 'in_stock', 'sold', 'sale', ?, 'pending');`,
        [Crypto.randomUUID(), shop.id, item.id, `Sold through ${saleNumber}`],
      );
    }

    // Save payment only when an amount was received
    if (paymentAmountPaisa > 0) {
      db.runSync(
        `INSERT INTO payments (
          id,
          sale_id,
          amount_paisa,
          payment_method,
          payment_date,
          reference_number,
          notes,
          sync_status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 'pending');`,
        [
          Crypto.randomUUID(),
          saleId,
          paymentAmountPaisa,
          input.paymentMethod || "cash",
          saleDate,
          input.referenceNumber?.trim() || null,
          input.paymentNotes?.trim() || null,
        ],
      );
    }

    // Queue the complete sale for cloud synchronization.
    // The sale sync handler must upload its items and payment
    // together with the sale, using saleId as its idempotency key.
    db.runSync(
      `INSERT INTO sync_queue (
        id,
        entity_type,
        entity_id,
        operation
      )
      VALUES (?, 'sales', ?, 'upsert')
      ON CONFLICT(entity_type, entity_id)
      DO UPDATE SET
        operation = 'upsert',
        created_at = CURRENT_TIMESTAMP,
        last_error = NULL;`,
      [Crypto.randomUUID(), saleId],
    );
  });

  const totalAmountPaisa = subtotalPaisa - discountPaisa + taxPaisa;

  return {
    saleId,
    saleNumber,
    subtotalPaisa,
    discountPaisa,
    taxPaisa,
    totalAmountPaisa,
    paidAmountPaisa: paymentAmountPaisa,
    remainingBalancePaisa: totalAmountPaisa - paymentAmountPaisa,
    itemCount: inventoryItems.length,
    syncStatus: "pending",
  };
}
