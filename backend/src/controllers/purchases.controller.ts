// import type { Request, Response } from "express";
// import { pool } from "../config/db.js";
// import type { CreatePurchaseBody } from "../types/purchases.types.js";

// // Convert rupees into paisa to avoid floating-point calculation errors.
// const toPaisa = (value: unknown): number => {
//   const amount = Number(value);

//   if (!Number.isFinite(amount) || amount < 0) {
//     throw new Error("INVALID_AMOUNT");
//   }

//   return Math.round(amount * 100);
// };

// const formatMoney = (paisa: number): string => {
//   return (paisa / 100).toFixed(2);
// };

// // POST /api/v1/purchases
// export const createPurchase = async (req: Request, res: Response) => {
//   const body = req.body as CreatePurchaseBody;
//   const shopId = req.user!.shopId;

//   const client = await pool.connect();
//   let transactionStarted = false;

//   try {
//     const {
//       purchase_date,
//       items,
//       transport_cost = 0,
//       other_cost = 0,
//       notes,
//     } = body;

//     // 1. Validate purchase items.
//     if (!Array.isArray(items) || items.length === 0) {
//       return res.status(400).json({
//         success: false,
//         message: "At least one purchase item is required.",
//       });
//     }

//     if (items.length > 100) {
//       return res.status(400).json({
//         success: false,
//         message: "A purchase cannot contain more than 100 product lines.",
//       });
//     }

//     const normalizedItems = items.map((item) => {
//       if (
//         !item ||
//         typeof item.product_id !== "string" ||
//         !item.product_id.trim()
//       ) {
//         throw new Error("INVALID_PRODUCT");
//       }

//       const supplierId =
//         typeof item.supplier_id === "string" && item.supplier_id.trim()
//           ? item.supplier_id.trim()
//           : null;

//       const quantity = Number(item.quantity);

//       if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > 1000) {
//         throw new Error("INVALID_QUANTITY");
//       }

//       const unitPricePaisa = toPaisa(item.unit_purchase_price);

//       if (unitPricePaisa <= 0) {
//         throw new Error("INVALID_UNIT_PRICE");
//       }

//       return {
//         productId: item.product_id.trim(),
//         supplierId,
//         quantity,
//         unitPricePaisa,
//         lineSubtotalPaisa: unitPricePaisa * quantity,
//       };
//     });

//     // 2. Validate additional costs.
//     const transportPaisa = toPaisa(transport_cost);
//     const otherPaisa = toPaisa(other_cost);

//     const subtotalPaisa = normalizedItems.reduce(
//       (total, item) => total + item.lineSubtotalPaisa,
//       0,
//     );

//     const extraCostPaisa = transportPaisa + otherPaisa;
//     const totalPaisa = subtotalPaisa + extraCostPaisa;

//     if (!Number.isSafeInteger(totalPaisa)) {
//       throw new Error("INVALID_AMOUNT");
//     }

//     // 3. Validate purchase date.
//     if (
//       purchase_date &&
//       (!/^\d{4}-\d{2}-\d{2}$/.test(purchase_date) ||
//         !Number.isFinite(Date.parse(`${purchase_date}T00:00:00Z`)) ||
//         new Date(`${purchase_date}T00:00:00Z`).toISOString().slice(0, 10) !==
//           purchase_date)
//     ) {
//       return res.status(400).json({
//         success: false,
//         message: "Purchase date must be a valid YYYY-MM-DD date.",
//       });
//     }

//     await client.query("BEGIN");
//     transactionStarted = true;

//     // 4. Lock the shop to safely generate purchase and model numbers.
//     const shopResult = await client.query(
//       `
//       SELECT id, model_code_prefix
//       FROM shops
//       WHERE id = $1 AND is_active = TRUE
//       FOR UPDATE
//       `,
//       [shopId],
//     );

//     if (shopResult.rows.length === 0) {
//       throw new Error("SHOP_NOT_FOUND");
//     }

//     const modelCodePrefix = String(
//       shopResult.rows[0].model_code_prefix || "SHOP",
//     ).toUpperCase();

//     if (!/^[A-Z0-9]{1,10}$/.test(modelCodePrefix)) {
//       throw new Error("INVALID_MODEL_PREFIX");
//     }

//     // 5. Validate all selected suppliers belong to this shop.
//     const supplierIds = [
//       ...new Set(
//         normalizedItems
//           .map((item) => item.supplierId)
//           .filter((id): id is string => id !== null),
//       ),
//     ];

//     if (supplierIds.length > 0) {
//       const suppliersResult = await client.query(
//         `
//         SELECT id
//         FROM suppliers
//         WHERE shop_id = $1
//           AND id = ANY($2::uuid[])
//         `,
//         [shopId, supplierIds],
//       );

//       if (suppliersResult.rows.length !== supplierIds.length) {
//         throw new Error("SUPPLIER_NOT_FOUND");
//       }
//     }

//     // 6. Validate products.
//     // Use distinct IDs because the same product may appear
//     // in multiple purchase lines with different suppliers.
//     const productIds = [
//       ...new Set(normalizedItems.map((item) => item.productId)),
//     ];

//     const productsResult = await client.query(
//       `
//   SELECT id, product_name
// FROM products
//   WHERE shop_id = $1
//     AND id = ANY($2::uuid[])
//     AND is_active = TRUE
//   `,
//       [shopId, productIds],
//     );

//     if (productsResult.rows.length !== productIds.length) {
//       throw new Error("PRODUCT_NOT_FOUND");
//     }

//     const productNames = new Map<string, string>(
//       productsResult.rows.map((product) => [product.id, product.product_name]),
//     );

//     // 7. Generate purchase number.
//     const purchaseNumberResult = await client.query(
//       `
//       SELECT COALESCE(
//         MAX(
//           SUBSTRING(purchase_number FROM '^PUR-([0-9]+)$')::BIGINT
//         ),
//         0
//       ) + 1 AS next_number
//       FROM purchases
//       WHERE shop_id = $1
//       `,
//       [shopId],
//     );

//     const purchaseNumber = `PUR-${String(
//       purchaseNumberResult.rows[0].next_number,
//     ).padStart(4, "0")}`;

//     // 8. Insert purchase header.
//     // supplier_id is kept for backward compatibility with old records.
//     // New supplier information is stored on purchase_items.
//     const purchaseResult = await client.query(
//       `
//       INSERT INTO purchases (
//         shop_id,
//         supplier_id,
//         purchase_number,
//         purchase_date,
//         subtotal,
//         transport_cost,
//         other_cost,
//         total_amount,
//         notes,
//         status
//       )
//       VALUES (
//         $1, NULL, $2, COALESCE($3::date, CURRENT_DATE),
//         $4, $5, $6, $7, $8, 'received'
//       )
//       RETURNING id, purchase_number, purchase_date
//       `,
//       [
//         shopId,
//         purchaseNumber,
//         purchase_date || null,
//         formatMoney(subtotalPaisa),
//         formatMoney(transportPaisa),
//         formatMoney(otherPaisa),
//         formatMoney(totalPaisa),
//         notes?.trim() || null,
//       ],
//     );

//     const purchase = purchaseResult.rows[0];

//     // 9. Find the next available model number.
//     const modelNumberResult = await client.query(
//       `
//       SELECT COALESCE(
//         MAX(
//           SUBSTRING(model_number FROM '[0-9]+$')::BIGINT
//         ),
//         0
//       ) + 1 AS next_number
//       FROM inventory_items
//       WHERE shop_id = $1
//         AND model_number ~ ('^' || $2 || '-[0-9]+$')
//       `,
//       [shopId, modelCodePrefix],
//     );

//     let nextModelNumber = Number(modelNumberResult.rows[0].next_number);

//     // Track the remaining shared extra costs.
//     let remainingExtraPaisa = extraCostPaisa;

//     const createdItems = [];

//     // 10. Insert purchase lines and inventory records.
//     for (let index = 0; index < normalizedItems.length; index++) {
//       const item = normalizedItems[index];

//       // Allocate shared costs proportionally.
//       // The final line receives any rounding remainder.
//       const allocatedExtraPaisa =
//         index === normalizedItems.length - 1
//           ? remainingExtraPaisa
//           : Math.round(
//               (extraCostPaisa * item.lineSubtotalPaisa) / subtotalPaisa,
//             );

//       remainingExtraPaisa -= allocatedExtraPaisa;

//       const totalLandedCostPaisa = item.lineSubtotalPaisa + allocatedExtraPaisa;

//       const landedUnitCostPaisa = Math.round(
//         totalLandedCostPaisa / item.quantity,
//       );

//       // Save the supplier against this individual purchase line.
//       const purchaseItemResult = await client.query(
//         `
//         INSERT INTO purchase_items (
//           purchase_id,
//           product_id,
//           supplier_id,
//           quantity,
//           unit_purchase_price,
//           allocated_extra_cost,
//           landed_unit_cost
//         )
//         VALUES ($1, $2, $3, $4, $5, $6, $7)
//         RETURNING id
//         `,
//         [
//           purchase.id,
//           item.productId,
//           item.supplierId,
//           item.quantity,
//           formatMoney(item.unitPricePaisa),
//           formatMoney(allocatedExtraPaisa),
//           formatMoney(landedUnitCostPaisa),
//         ],
//       );

//       const purchaseItemId = purchaseItemResult.rows[0].id;

//       // Generate one model number for every physical item.
//       const inventoryResult = await client.query(
//         `
//         INSERT INTO inventory_items (
//           shop_id,
//           product_id,
//           purchase_item_id,
//           model_number,
//           cost_price,
//           status
//         )
//         SELECT
//           $1,
//           $2,
//           $3,
//           $4 || '-' || LPAD(
//             ($5::BIGINT + generated.sequence_number)::TEXT,
//             6,
//             '0'
//           ),
//           $6,
//           'in_stock'
//         FROM generate_series(0, $7::INTEGER - 1)
//           AS generated(sequence_number)
//         RETURNING id, model_number, cost_price, status
//         `,
//         [
//           shopId,
//           item.productId,
//           purchaseItemId,
//           modelCodePrefix,
//           nextModelNumber,
//           formatMoney(landedUnitCostPaisa),
//           item.quantity,
//         ],
//       );

//       createdItems.push({
//         purchase_item_id: purchaseItemId,
//         product_id: item.productId,
//         product_name: productNames.get(item.productId),
//         supplier_id: item.supplierId,
//         quantity: item.quantity,
//         unit_purchase_price: formatMoney(item.unitPricePaisa),
//         allocated_extra_cost: formatMoney(allocatedExtraPaisa),
//         landed_unit_cost: formatMoney(landedUnitCostPaisa),
//         inventory: inventoryResult.rows,
//       });

//       nextModelNumber += item.quantity;
//     }

//     await client.query("COMMIT");
//     transactionStarted = false;

//     return res.status(201).json({
//       success: true,
//       message: "Purchase recorded and inventory added successfully.",
//       data: {
//         purchase_id: purchase.id,
//         purchase_number: purchase.purchase_number,
//         purchase_date: purchase.purchase_date,
//         subtotal: formatMoney(subtotalPaisa),
//         transport_cost: formatMoney(transportPaisa),
//         other_cost: formatMoney(otherPaisa),
//         total_amount: formatMoney(totalPaisa),
//         total_quantity: normalizedItems.reduce(
//           (total, item) => total + item.quantity,
//           0,
//         ),
//         items: createdItems,
//       },
//     });
//   } catch (error) {
//     if (transactionStarted) {
//       await client.query("ROLLBACK");
//     }

//     const message = error instanceof Error ? error.message : "UNKNOWN_ERROR";

//     console.error("Create purchase error:", error);

//     const errors: Record<string, { status: number; message: string }> = {
//       INVALID_AMOUNT: {
//         status: 400,
//         message: "Purchase amounts must be valid non-negative numbers.",
//       },
//       INVALID_PRODUCT: {
//         status: 400,
//         message: "Every item must have a valid product ID.",
//       },
//       INVALID_QUANTITY: {
//         status: 400,
//         message:
//           "Each quantity must be a positive whole number (maximum 1000).",
//       },
//       INVALID_UNIT_PRICE: {
//         status: 400,
//         message: "Unit purchase price must be greater than zero.",
//       },
//       SHOP_NOT_FOUND: {
//         status: 404,
//         message: "Active shop not found.",
//       },
//       SUPPLIER_NOT_FOUND: {
//         status: 404,
//         message: "One or more suppliers were not found in your shop.",
//       },
//       PRODUCT_NOT_FOUND: {
//         status: 404,
//         message: "One or more active products were not found in your shop.",
//       },
//       INVALID_MODEL_PREFIX: {
//         status: 400,
//         message: "Shop model-number prefix is invalid.",
//       },
//     };

//     const knownError = errors[message];

//     return res.status(knownError?.status || 500).json({
//       success: false,
//       message: knownError?.message || "Failed to record purchase.",
//     });
//   } finally {
//     client.release();
//   }
// };

import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { pool } from "../config/db.js";
import type {
  CreatePurchaseBody,
  PurchaseInventoryInput,
} from "../types/purchases.types.js";
import { cleanModelCodePrefix } from "../utils/modelCodePrefix.js";

// Convert rupees into paisa to avoid floating-point calculation errors.
const toPaisa = (value: unknown): number => {
  const amount = Number(value);

  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("INVALID_AMOUNT");
  }

  return Math.round(amount * 100);
};

const formatMoney = (paisa: number): string => {
  return (paisa / 100).toFixed(2);
};

const isValidUUID = (value: unknown): value is string => {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
};

// Keep the model numbers made offline, except those already used by another
// item of the shop. Those get the next free numbers.
async function resolveModelNumbers(
  client: PoolClient,
  shopId: string,
  prefix: string,
  inventory: PurchaseInventoryInput[],
  minimumNumber: number,
): Promise<Map<string, string>> {
  const requested = inventory.map((item) => ({
    id: item.id,
    modelNumber: item.model_number.trim(),
  }));

  const takenResult = await client.query<{ model_number: string }>(
    `SELECT model_number
     FROM inventory_items
     WHERE shop_id = $1
       AND model_number = ANY($2::text[])`,
    [shopId, requested.map((item) => item.modelNumber)],
  );
  const taken = new Set(takenResult.rows.map((row) => row.model_number));

  if (taken.size === 0) {
    return new Map(requested.map((item) => [item.id, item.modelNumber]));
  }

  const highestResult = await client.query<{ highest: string }>(
    `SELECT COALESCE(
       MAX(SUBSTRING(model_number FROM '[0-9]+$')::BIGINT),
       0
     ) AS highest
     FROM inventory_items
     WHERE shop_id = $1
       AND model_number ~ ('^' || $2 || '-[0-9]+$')`,
    [shopId, prefix],
  );

  const ownNumbers = requested
    .filter((item) => item.modelNumber.startsWith(`${prefix}-`))
    .map((item) => Number(item.modelNumber.slice(prefix.length + 1)))
    .filter(Number.isSafeInteger);

  let next = Math.max(
    Number(highestResult.rows[0].highest) + 1,
    minimumNumber,
    ...ownNumbers.map((value) => value + 1),
  );

  return new Map(
    requested.map((item) => [
      item.id,
      taken.has(item.modelNumber)
        ? `${prefix}-${String(next++).padStart(6, "0")}`
        : item.modelNumber,
    ]),
  );
}

// POST /api/v1/purchases
export const createPurchase = async (req: Request, res: Response) => {
  const body = req.body as CreatePurchaseBody;
  const shopId = req.user!.shopId;

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    const {
      id,
      purchase_number,
      purchase_date,
      items,
      next_model_number,
      transport_cost = 0,
      other_cost = 0,
      notes,
    } = body;

    // An ID identifies a purchase coming from offline SQLite.
    const isOfflineSync = id !== undefined;

    // 1. Validate offline purchase identifiers.
    if (isOfflineSync) {
      if (!isValidUUID(id)) {
        throw new Error("INVALID_PURCHASE_ID");
      }

      if (
        typeof purchase_number !== "string" ||
        !purchase_number.trim() ||
        purchase_number.length > 50
      ) {
        throw new Error("INVALID_PURCHASE_NUMBER");
      }
    }

    // 2. Validate purchase items.
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one purchase item is required.",
      });
    }

    if (items.length > 100) {
      return res.status(400).json({
        success: false,
        message: "A purchase cannot contain more than 100 product lines.",
      });
    }

    const normalizedItems = items.map((item) => {
      if (
        !item ||
        typeof item.product_id !== "string" ||
        !item.product_id.trim()
      ) {
        throw new Error("INVALID_PRODUCT");
      }

      if (isOfflineSync && !isValidUUID(item.id)) {
        throw new Error("INVALID_PURCHASE_ITEM_ID");
      }

      const supplierId =
        typeof item.supplier_id === "string" && item.supplier_id.trim()
          ? item.supplier_id.trim()
          : null;

      const quantity = Number(item.quantity);

      if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > 1000) {
        throw new Error("INVALID_QUANTITY");
      }

      const unitPricePaisa = toPaisa(item.unit_purchase_price);

      if (unitPricePaisa <= 0) {
        throw new Error("INVALID_UNIT_PRICE");
      }

      // Offline purchases must include their original inventory records.
      if (
        isOfflineSync &&
        (!Array.isArray(item.inventory) || item.inventory.length !== quantity)
      ) {
        throw new Error("INVALID_INVENTORY");
      }

      const inventory = item.inventory ?? [];

      if (isOfflineSync) {
        for (const inventoryItem of inventory) {
          if (
            !isValidUUID(inventoryItem.id) ||
            typeof inventoryItem.model_number !== "string" ||
            !inventoryItem.model_number.trim() ||
            inventoryItem.model_number.length > 100
          ) {
            throw new Error("INVALID_INVENTORY");
          }
        }
      }

      return {
        id: item.id,
        productId: item.product_id.trim(),
        supplierId,
        quantity,
        unitPricePaisa,
        lineSubtotalPaisa: unitPricePaisa * quantity,
        inventory,
      };
    });

    // Check duplicate item IDs and inventory IDs/model numbers in the request.
    if (isOfflineSync) {
      const itemIds = normalizedItems.map((item) => item.id);
      const inventoryIds = normalizedItems.flatMap((item) =>
        item.inventory.map((inventoryItem) => inventoryItem.id),
      );
      const modelNumbers = normalizedItems.flatMap((item) =>
        item.inventory.map((inventoryItem) => inventoryItem.model_number),
      );

      if (new Set(itemIds).size !== itemIds.length) {
        throw new Error("DUPLICATE_REQUEST_ID");
      }

      if (new Set(inventoryIds).size !== inventoryIds.length) {
        throw new Error("DUPLICATE_REQUEST_ID");
      }

      if (new Set(modelNumbers).size !== modelNumbers.length) {
        throw new Error("DUPLICATE_REQUEST_MODEL");
      }
    }

    // 3. Validate additional costs.
    const transportPaisa = toPaisa(transport_cost);
    const otherPaisa = toPaisa(other_cost);

    const subtotalPaisa = normalizedItems.reduce(
      (total, item) => total + item.lineSubtotalPaisa,
      0,
    );

    const extraCostPaisa = transportPaisa + otherPaisa;
    const totalPaisa = subtotalPaisa + extraCostPaisa;

    if (!Number.isSafeInteger(totalPaisa)) {
      throw new Error("INVALID_AMOUNT");
    }

    // 4. Validate purchase date.
    if (
      purchase_date &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(purchase_date) ||
        !Number.isFinite(Date.parse(`${purchase_date}T00:00:00Z`)) ||
        new Date(`${purchase_date}T00:00:00Z`).toISOString().slice(0, 10) !==
          purchase_date)
    ) {
      return res.status(400).json({
        success: false,
        message: "Purchase date must be a valid YYYY-MM-DD date.",
      });
    }

    await client.query("BEGIN");
    transactionStarted = true;

    // 5. Lock the shop to safely generate purchase/model numbers.
    const shopResult = await client.query(
      `
      SELECT id, model_code_prefix
      FROM shops
      WHERE id = $1 AND is_active = TRUE
      FOR UPDATE
      `,
      [shopId],
    );

    if (shopResult.rows.length === 0) {
      throw new Error("SHOP_NOT_FOUND");
    }

    const modelCodePrefix = cleanModelCodePrefix(
      shopResult.rows[0].model_code_prefix,
    );

    // 6. Check whether this offline purchase was already synchronized.
    // This prevents duplicate records when the mobile app retries.
    if (isOfflineSync) {
      const existingPurchase = await client.query(
        `
        SELECT id, purchase_number, purchase_date
        FROM purchases
        WHERE id = $1 AND shop_id = $2
        `,
        [id, shopId],
      );

      if (existingPurchase.rows.length > 0) {
        const existing = existingPurchase.rows[0];

        // The app may have missed the first answer, so repeat the numbers.
        const existingInventory = await client.query(
          `
          SELECT i.id, i.model_number
          FROM inventory_items i
          JOIN purchase_items pi ON pi.id = i.purchase_item_id
          WHERE pi.purchase_id = $1
          `,
          [id],
        );

        await client.query("COMMIT");
        transactionStarted = false;

        return res.status(200).json({
          success: true,
          already_synced: true,
          message: "This purchase was already synchronized.",
          data: {
            purchase_id: existing.id,
            purchase_number: existing.purchase_number,
            purchase_date: existing.purchase_date,
            inventory: existingInventory.rows,
          },
        });
      }
    }

    // 7. Validate suppliers.
    const supplierIds = [
      ...new Set(
        normalizedItems
          .map((item) => item.supplierId)
          .filter((supplierId): supplierId is string => supplierId !== null),
      ),
    ];

    if (supplierIds.length > 0) {
      const suppliersResult = await client.query(
        `
        SELECT id
        FROM suppliers
        WHERE shop_id = $1
          AND id = ANY($2::uuid[])
        `,
        [shopId, supplierIds],
      );

      if (suppliersResult.rows.length !== supplierIds.length) {
        throw new Error("SUPPLIER_NOT_FOUND");
      }
    }

    // 8. Validate products.
    const productIds = [
      ...new Set(normalizedItems.map((item) => item.productId)),
    ];

    const productsResult = await client.query(
      `
      SELECT id, product_name
      FROM products
      WHERE shop_id = $1
        AND id = ANY($2::uuid[])
        AND (is_active = TRUE OR $3)
      `,
      // Stock bought offline has already arrived, even if the product
      // was deactivated before the purchase was uploaded.
      [shopId, productIds, isOfflineSync],
    );

    if (productsResult.rows.length !== productIds.length) {
      throw new Error("PRODUCT_NOT_FOUND");
    }

    const productNames = new Map<string, string>(
      productsResult.rows.map((product) => [product.id, product.product_name]),
    );

    // 9. Generate or preserve the purchase number. Two devices can pick the
    // same number while offline, so a number that is taken gets replaced.
    let finalPurchaseNumber = purchase_number?.trim();

    const numberTaken =
      isOfflineSync &&
      (
        await client.query(
          `SELECT 1
           FROM purchases
           WHERE shop_id = $1 AND purchase_number = $2`,
          [shopId, finalPurchaseNumber],
        )
      ).rows.length > 0;

    if (!isOfflineSync || numberTaken) {
      const purchaseNumberResult = await client.query(
        `
        SELECT COALESCE(
          MAX(
            SUBSTRING(purchase_number FROM '^PUR-([0-9]+)$')::BIGINT
          ),
          0
        ) + 1 AS next_number
        FROM purchases
        WHERE shop_id = $1
        `,
        [shopId],
      );

      finalPurchaseNumber = `PUR-${String(
        purchaseNumberResult.rows[0].next_number,
      ).padStart(4, "0")}`;
    }

    // 10. Insert purchase header.
    const purchaseResult = await client.query(
      `
      INSERT INTO purchases (
        id,
        shop_id,
        supplier_id,
        purchase_number,
        purchase_date,
        subtotal,
        transport_cost,
        other_cost,
        total_amount,
        notes,
        status
      )
      VALUES (
        COALESCE($1::uuid, gen_random_uuid()),
        $2, NULL, $3, COALESCE($4::date, CURRENT_DATE),
        $5, $6, $7, $8, $9, 'received'
      )
      RETURNING id, purchase_number, purchase_date
      `,
      [
        isOfflineSync ? id : null,
        shopId,
        finalPurchaseNumber,
        purchase_date || null,
        formatMoney(subtotalPaisa),
        formatMoney(transportPaisa),
        formatMoney(otherPaisa),
        formatMoney(totalPaisa),
        notes?.trim() || null,
      ],
    );

    const purchase = purchaseResult.rows[0];

    // 11. Get the next available model number for normal online purchases.
    let nextModelNumber = 1;

    if (!isOfflineSync) {
      const modelNumberResult = await client.query(
        `
        SELECT COALESCE(
          MAX(
            SUBSTRING(model_number FROM '[0-9]+$')::BIGINT
          ),
          0
        ) + 1 AS next_number
        FROM inventory_items
        WHERE shop_id = $1
          AND model_number ~ ('^' || $2 || '-[0-9]+$')
        `,
        [shopId, modelCodePrefix],
      );

      nextModelNumber = Number(modelNumberResult.rows[0].next_number);
    }

    // 12. Insert purchase items and inventory.
    // Model numbers made offline can clash with another device in the same way.
    const modelNumbers = isOfflineSync
      ? await resolveModelNumbers(
          client,
          shopId,
          modelCodePrefix,
          normalizedItems.flatMap((item) => item.inventory),
          Number(next_model_number) || 1,
        )
      : new Map<string, string>();

    let remainingExtraPaisa = extraCostPaisa;

    const createdItems = [];

    for (let index = 0; index < normalizedItems.length; index++) {
      const item = normalizedItems[index];

      // Allocate shared costs proportionally.
      // The last line receives any rounding remainder.
      const allocatedExtraPaisa =
        index === normalizedItems.length - 1
          ? remainingExtraPaisa
          : subtotalPaisa > 0
            ? Math.round(
                (extraCostPaisa * item.lineSubtotalPaisa) / subtotalPaisa,
              )
            : 0;

      remainingExtraPaisa -= allocatedExtraPaisa;

      const totalLandedCostPaisa = item.lineSubtotalPaisa + allocatedExtraPaisa;

      const landedUnitCostPaisa = Math.round(
        totalLandedCostPaisa / item.quantity,
      );

      // Preserve the mobile purchase-item UUID when synchronizing.
      const purchaseItemResult = await client.query(
        `
        INSERT INTO purchase_items (
          id,
          purchase_id,
          product_id,
          supplier_id,
          quantity,
          unit_purchase_price,
          allocated_extra_cost,
          landed_unit_cost,
          quantity_remaining
        )
        VALUES (
          COALESCE($1::uuid, gen_random_uuid()),
          $2, $3, $4, $5, $6, $7, $8, $5
        )
        RETURNING id
        `,
        [
          isOfflineSync ? item.id : null,
          purchase.id,
          item.productId,
          item.supplierId,
          item.quantity,
          formatMoney(item.unitPricePaisa),
          formatMoney(allocatedExtraPaisa),
          formatMoney(landedUnitCostPaisa),
        ],
      );

      const purchaseItemId = purchaseItemResult.rows[0].id;

      let inventoryResult;

      if (isOfflineSync) {
        // Preserve every local inventory UUID and model number.
        const inventoryRows = [];

        for (const inventoryItem of item.inventory) {
          const result = await client.query(
            `
            INSERT INTO inventory_items (
              id,
              shop_id,
              product_id,
              purchase_item_id,
              model_number,
              cost_price,
              status
            )
            VALUES ($1, $2, $3, $4, $5, $6, 'in_stock')
            RETURNING id, model_number, cost_price, status
            `,
            [
              inventoryItem.id,
              shopId,
              item.productId,
              purchaseItemId,
              modelNumbers.get(inventoryItem.id),
              formatMoney(landedUnitCostPaisa),
            ],
          );

          inventoryRows.push(result.rows[0]);
        }

        inventoryResult = { rows: inventoryRows };
      } else {
        // Existing online behavior: PostgreSQL generates model numbers.
        inventoryResult = await client.query(
          `
          INSERT INTO inventory_items (
            shop_id,
            product_id,
            purchase_item_id,
            model_number,
            cost_price,
            status
          )
          SELECT
            $1,
            $2,
            $3,
            $4 || '-' || LPAD(
              ($5::BIGINT + generated.sequence_number)::TEXT,
              6,
              '0'
            ),
            $6,
            'in_stock'
          FROM generate_series(0, $7::INTEGER - 1)
            AS generated(sequence_number)
          RETURNING id, model_number, cost_price, status
          `,
          [
            shopId,
            item.productId,
            purchaseItemId,
            modelCodePrefix,
            nextModelNumber,
            formatMoney(landedUnitCostPaisa),
            item.quantity,
          ],
        );

        nextModelNumber += item.quantity;
      }

      createdItems.push({
        purchase_item_id: purchaseItemId,
        product_id: item.productId,
        product_name: productNames.get(item.productId),
        supplier_id: item.supplierId,
        quantity: item.quantity,
        unit_purchase_price: formatMoney(item.unitPricePaisa),
        allocated_extra_cost: formatMoney(allocatedExtraPaisa),
        landed_unit_cost: formatMoney(landedUnitCostPaisa),
        inventory: inventoryResult.rows,
      });
    }

    await client.query("COMMIT");
    transactionStarted = false;

    return res.status(201).json({
      success: true,
      message: isOfflineSync
        ? "Offline purchase synchronized successfully."
        : "Purchase recorded and inventory added successfully.",
      data: {
        purchase_id: purchase.id,
        purchase_number: purchase.purchase_number,
        purchase_date: purchase.purchase_date,
        subtotal: formatMoney(subtotalPaisa),
        transport_cost: formatMoney(transportPaisa),
        other_cost: formatMoney(otherPaisa),
        total_amount: formatMoney(totalPaisa),
        total_quantity: normalizedItems.reduce(
          (total, item) => total + item.quantity,
          0,
        ),
        items: createdItems,
        // Final numbers, so the app can correct the ones it made offline.
        ...(isOfflineSync && {
          inventory: [...modelNumbers].map(([inventoryId, modelNumber]) => ({
            id: inventoryId,
            model_number: modelNumber,
          })),
        }),
      },
    });
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK");
    }

    const message = error instanceof Error ? error.message : "UNKNOWN_ERROR";

    const pgError = error as {
      code?: string;
      constraint?: string;
    };

    console.error("Create purchase error:", error);

    // Unique constraint violations mean an ID or number already exists.
    if (pgError.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "A purchase ID, purchase number, inventory ID, or model number already exists.",
      });
    }

    const errors: Record<string, { status: number; message: string }> = {
      INVALID_AMOUNT: {
        status: 400,
        message: "Purchase amounts must be valid non-negative numbers.",
      },
      INVALID_PRODUCT: {
        status: 400,
        message: "Every item must have a valid product ID.",
      },
      INVALID_QUANTITY: {
        status: 400,
        message:
          "Each quantity must be a positive whole number (maximum 1000).",
      },
      INVALID_UNIT_PRICE: {
        status: 400,
        message: "Unit purchase price must be greater than zero.",
      },
      INVALID_PURCHASE_ID: {
        status: 400,
        message: "Invalid offline purchase ID.",
      },
      INVALID_PURCHASE_NUMBER: {
        status: 400,
        message: "A valid offline purchase number is required.",
      },
      INVALID_PURCHASE_ITEM_ID: {
        status: 400,
        message: "Every offline purchase item must have a valid UUID.",
      },
      INVALID_INVENTORY: {
        status: 400,
        message:
          "Offline inventory must contain a valid ID and model number for every purchased unit.",
      },
      DUPLICATE_REQUEST_ID: {
        status: 400,
        message: "Duplicate IDs were found in the offline purchase.",
      },
      DUPLICATE_REQUEST_MODEL: {
        status: 400,
        message: "Duplicate model numbers were found in the offline purchase.",
      },
      SHOP_NOT_FOUND: {
        status: 404,
        message: "Active shop not found.",
      },
      SUPPLIER_NOT_FOUND: {
        status: 404,
        message: "One or more suppliers were not found in your shop.",
      },
      PRODUCT_NOT_FOUND: {
        status: 404,
        message: "One or more active products were not found in your shop.",
      },
    };

    const knownError = errors[message];

    return res.status(knownError?.status || 500).json({
      success: false,
      message: knownError?.message || "Failed to record purchase.",
    });
  } finally {
    client.release();
  }
};
