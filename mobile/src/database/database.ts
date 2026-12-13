import * as Crypto from "expo-crypto";
import * as SQLite from "expo-sqlite";

let activeLocalShopId: number | null = null;
// Open or create the local database
export const db = SQLite.openDatabaseSync("shop_manage.db");

// Generate the model-code prefix from the shop name
export function generateModelCodePrefix(shopName: string): string {
  const words = shopName
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean);

  if (words.length === 1) {
    return words[0].slice(0, 3).toUpperCase();
  }

  return words
    .map((word) => word[0])
    .join("")
    .slice(0, 10)
    .toUpperCase();
}

// Shop type
export type Shop = {
  id: number;
  cloud_id: string;
  shop_name: string;
  owner_name: string | null;
  phone: string | null;
  model_code_prefix: string;
  next_model_number: number;
  sync_status: string;
  created_at: string;
  email: string | null;
  address: string | null;
};

// Initialize database and update older database versions
export function initializeDatabase() {
  db.execSync(`
    CREATE TABLE IF NOT EXISTS shops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_name TEXT NOT NULL,
      owner_name TEXT,
      phone TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Check existing columns before adding new ones
  const columns = db.getAllSync<{ name: string }>("PRAGMA table_info(shops);");

  const existingColumns = columns.map((column) => column.name);

  // Add email column if it does not exist
  if (!existingColumns.includes("email")) {
    db.execSync("ALTER TABLE shops ADD COLUMN email TEXT;");
  }

  // Add address column if it does not exist
  if (!existingColumns.includes("address")) {
    db.execSync("ALTER TABLE shops ADD COLUMN address TEXT;");
  }

  if (!existingColumns.includes("cloud_id")) {
    db.execSync("ALTER TABLE shops ADD COLUMN cloud_id TEXT;");
  }

  if (!existingColumns.includes("model_code_prefix")) {
    db.execSync("ALTER TABLE shops ADD COLUMN model_code_prefix TEXT;");
  }

  if (!existingColumns.includes("next_model_number")) {
    db.execSync(
      "ALTER TABLE shops ADD COLUMN next_model_number INTEGER NOT NULL DEFAULT 1;",
    );
  }

  if (!existingColumns.includes("sync_status")) {
    db.execSync(
      "ALTER TABLE shops ADD COLUMN sync_status TEXT NOT NULL DEFAULT 'pending';",
    );
  }

  // Update existing shop records that do not have cloud IDs
  const oldShops = db.getAllSync<{
    id: number;
    shop_name: string;
    cloud_id: string | null;
    model_code_prefix: string | null;
  }>("SELECT * FROM shops;");

  for (const shop of oldShops) {
    if (!shop.cloud_id) {
      db.runSync("UPDATE shops SET cloud_id = ? WHERE id = ?", [
        Crypto.randomUUID(),
        shop.id,
      ]);
    }

    if (!shop.model_code_prefix) {
      db.runSync("UPDATE shops SET model_code_prefix = ? WHERE id = ?", [
        generateModelCodePrefix(shop.shop_name),
        shop.id,
      ]);
    }
  }
  // Enable SQLite foreign-key relationships
  db.execSync("PRAGMA foreign_keys = ON;");

  // Categories
  db.execSync(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      shop_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      sync_status TEXT NOT NULL DEFAULT 'pending',

      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE RESTRICT
    );

    CREATE UNIQUE INDEX IF NOT EXISTS unique_category_per_shop
    ON categories(shop_id, name COLLATE NOCASE);
  `);

  db.execSync(`
    CREATE TABLE IF NOT EXISTS sale_returns (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  return_total_paisa INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
  `);

  // Products
  db.execSync(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      shop_id INTEGER NOT NULL,
      category_id TEXT,
      product_name TEXT NOT NULL,
      description TEXT,
      brand TEXT,
      material TEXT,
      color TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      sync_status TEXT NOT NULL DEFAULT 'pending',

      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE RESTRICT,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_products_shop_id
    ON products(shop_id);

    CREATE INDEX IF NOT EXISTS idx_products_category_id
    ON products(category_id);
  `);

  // Purchases
  db.execSync(`
    CREATE TABLE IF NOT EXISTS purchases (
      id TEXT PRIMARY KEY,
      shop_id INTEGER NOT NULL,
      supplier_id TEXT,
      purchase_number TEXT NOT NULL,
      purchase_date TEXT NOT NULL,
      subtotal_paisa INTEGER NOT NULL DEFAULT 0 CHECK(subtotal_paisa >= 0),
      transport_cost_paisa INTEGER NOT NULL DEFAULT 0 CHECK(transport_cost_paisa >= 0),
      other_cost_paisa INTEGER NOT NULL DEFAULT 0 CHECK(other_cost_paisa >= 0),
      total_amount_paisa INTEGER NOT NULL DEFAULT 0 CHECK(total_amount_paisa >= 0),
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'received'
        CHECK(status IN ('received', 'cancelled')),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      sync_status TEXT NOT NULL DEFAULT 'pending',

      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE RESTRICT,
      UNIQUE(shop_id, purchase_number)
    );

    CREATE INDEX IF NOT EXISTS idx_purchases_shop_id
    ON purchases(shop_id);
  `);

  // Purchase items
  db.execSync(`
    CREATE TABLE IF NOT EXISTS purchase_items (
      id TEXT PRIMARY KEY,
      purchase_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      unit_purchase_price_paisa INTEGER NOT NULL
        CHECK(unit_purchase_price_paisa >= 0),
      allocated_extra_cost_paisa INTEGER NOT NULL DEFAULT 0
        CHECK(allocated_extra_cost_paisa >= 0),
      landed_unit_cost_paisa INTEGER NOT NULL
        CHECK(landed_unit_cost_paisa >= 0),
      quantity_remaining INTEGER NOT NULL DEFAULT 0
        CHECK(quantity_remaining >= 0 AND quantity_remaining <= quantity),
      supplier_id TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      sync_status TEXT NOT NULL DEFAULT 'pending',

      FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE RESTRICT,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase_id
    ON purchase_items(purchase_id);

    CREATE INDEX IF NOT EXISTS idx_purchase_items_product_id
    ON purchase_items(product_id);
  `);

  // Individual furniture inventory items
  db.execSync(`
    CREATE TABLE IF NOT EXISTS inventory_items (
      id TEXT PRIMARY KEY,
      shop_id INTEGER NOT NULL,
      product_id TEXT NOT NULL,
      purchase_item_id TEXT NOT NULL,
      model_number TEXT NOT NULL,
      cost_price_paisa INTEGER NOT NULL CHECK(cost_price_paisa >= 0),
      status TEXT NOT NULL DEFAULT 'in_stock'
        CHECK(status IN (
          'in_stock',
          'sold',
          'damaged',
          'returned',
          'cancelled'
        )),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      sync_status TEXT NOT NULL DEFAULT 'pending',

      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE RESTRICT,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
      FOREIGN KEY (purchase_item_id) REFERENCES purchase_items(id)
        ON DELETE RESTRICT,

      UNIQUE(shop_id, model_number)
    );

    CREATE INDEX IF NOT EXISTS idx_inventory_product_id
    ON inventory_items(product_id);

    CREATE INDEX IF NOT EXISTS idx_inventory_status
    ON inventory_items(shop_id, status);
  `);

  // Inventory status history
  db.execSync(`
    CREATE TABLE IF NOT EXISTS inventory_adjustments (
      id TEXT PRIMARY KEY,
      shop_id INTEGER NOT NULL,
      inventory_item_id TEXT NOT NULL,
      previous_status TEXT NOT NULL,
      new_status TEXT NOT NULL,
      reason TEXT NOT NULL,
      notes TEXT,
      adjusted_by TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      sync_status TEXT NOT NULL DEFAULT 'pending',

      CHECK(previous_status <> new_status),

      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (inventory_item_id) REFERENCES inventory_items(id)
        ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_inventory_adjustments_item
    ON inventory_adjustments(inventory_item_id);
  `);

  // Sales table
  db.execSync(`
      CREATE TABLE IF NOT EXISTS sales (
        id TEXT PRIMARY KEY,
        shop_id INTEGER NOT NULL,
        customer_id TEXT,
        sale_number TEXT NOT NULL,
local_sale_number TEXT,
sale_date TEXT NOT NULL,

        customer_name TEXT,
        customer_phone TEXT,
        customer_email TEXT,
        customer_address TEXT,

        subtotal_paisa INTEGER NOT NULL DEFAULT 0,
        discount_paisa INTEGER NOT NULL DEFAULT 0,
        tax_paisa INTEGER NOT NULL DEFAULT 0,
        total_amount_paisa INTEGER NOT NULL DEFAULT 0,

        paid_amount_paisa INTEGER NOT NULL DEFAULT 0,
        exchange_credit_amount_paisa INTEGER NOT NULL DEFAULT 0,
        balance_adjusted_amount_paisa INTEGER NOT NULL DEFAULT 0,
        settled_amount_paisa INTEGER NOT NULL DEFAULT 0,
        remaining_balance_paisa INTEGER NOT NULL DEFAULT 0,

        returned_sale_amount_paisa INTEGER NOT NULL DEFAULT 0,
        returned_discount_paisa INTEGER NOT NULL DEFAULT 0,
        returned_good_cost_paisa INTEGER NOT NULL DEFAULT 0,

        actual_total_cost_paisa INTEGER NOT NULL DEFAULT 0,
        actual_gross_profit_paisa INTEGER NOT NULL DEFAULT 0,
        actual_profit_paisa INTEGER NOT NULL DEFAULT 0,

        return_status TEXT,
        returned_item_count INTEGER NOT NULL DEFAULT 0,
        total_item_count INTEGER NOT NULL DEFAULT 0,

        status TEXT,
        notes TEXT,

        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,

        sync_status TEXT NOT NULL DEFAULT 'pending',

        FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE RESTRICT,
        UNIQUE(shop_id, sale_number)
      );

      CREATE INDEX IF NOT EXISTS idx_sales_shop_date
      ON sales(shop_id, sale_date);

      CREATE INDEX IF NOT EXISTS idx_sales_sync_status
      ON sales(sync_status);
    `);

  // Add local_sale_number to existing sales table
  const saleColumns = db.getAllSync<{ name: string }>(
    "PRAGMA table_info(sales);",
  );

  if (!saleColumns.some((column) => column.name === "local_sale_number")) {
    db.execSync("ALTER TABLE sales ADD COLUMN local_sale_number TEXT;");
  }

  const salesColumns = db.getAllSync<{ name: string }>(
    `PRAGMA table_info(sales);`,
  );

  if (!salesColumns.some((column) => column.name === "cloud_id")) {
    db.execSync(`ALTER TABLE sales ADD COLUMN cloud_id TEXT;`);
  }

  // Preserve temporary offline numbers for existing pending sales
  db.runSync(
    `UPDATE sales
     SET local_sale_number = sale_number
     WHERE sync_status = 'pending'
       AND sale_number LIKE 'OFF-%'
       AND local_sale_number IS NULL;`,
  );

  // Prevent duplicate local sale references within a shop
  db.execSync(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_local_number
    ON sales(shop_id, local_sale_number)
    WHERE local_sale_number IS NOT NULL;
  `);

  // Sale items table
  db.execSync(`
      CREATE TABLE IF NOT EXISTS sale_items (
        id TEXT PRIMARY KEY,
        sale_id TEXT NOT NULL,
        inventory_item_id TEXT,
        model_number TEXT,
        product_name TEXT NOT NULL,
        type TEXT,
        quantity INTEGER NOT NULL DEFAULT 1,

        unit_sale_price_paisa INTEGER NOT NULL DEFAULT 0,
        unit_cost_price_paisa INTEGER NOT NULL DEFAULT 0,

        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        sync_status TEXT NOT NULL DEFAULT 'pending',

        FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id
      ON sale_items(sale_id);
    `);

  // Payments table
  db.execSync(`
      CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        sale_id TEXT NOT NULL,

        amount_paisa INTEGER NOT NULL DEFAULT 0,
        payment_method TEXT,
        payment_date TEXT,
        reference_number TEXT,
        notes TEXT,

        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        sync_status TEXT NOT NULL DEFAULT 'pending',

        FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_payments_sale_id
      ON payments(sale_id);
    `);

  // Customers table
  db.execSync(`
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      shop_id INTEGER NOT NULL,

      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      address TEXT,

      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,

      sync_status TEXT NOT NULL DEFAULT 'pending',

      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_customers_shop_id
    ON customers(shop_id);

    CREATE INDEX IF NOT EXISTS idx_customers_name
    ON customers(shop_id, name);

    CREATE INDEX IF NOT EXISTS idx_customers_phone
    ON customers(shop_id, phone);
  `);

  // Warranty policies
  db.execSync(`
    CREATE TABLE IF NOT EXISTS warranty_policies (
      id TEXT PRIMARY KEY,
      shop_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      duration_value INTEGER,
      duration_unit TEXT,
      coverage TEXT,
      exclusions TEXT,
      terms TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      sync_status TEXT NOT NULL DEFAULT 'synced',

      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_warranty_policies_shop
    ON warranty_policies(shop_id);
  `);

  // Cloud synchronization queue
  db.execSync(`
    CREATE TABLE IF NOT EXISTS sync_queue (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      operation TEXT NOT NULL DEFAULT 'upsert'
        CHECK(operation IN ('upsert', 'delete')),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,

      UNIQUE(entity_type, entity_id)
    );

    CREATE INDEX IF NOT EXISTS idx_sync_queue_created_at
    ON sync_queue(created_at);
  `);

  // Suppliers
  db.execSync(`
    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      shop_id INTEGER NOT NULL,
      supplier_name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      address TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      sync_status TEXT NOT NULL DEFAULT 'synced',

      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_suppliers_shop_id
    ON suppliers(shop_id);
  `);

  // Add cloud_id to existing suppliers table
  const supplierColumns = db.getAllSync<{ name: string }>(
    "PRAGMA table_info(suppliers);",
  );

  if (!supplierColumns.some((column) => column.name === "cloud_id")) {
    db.execSync("ALTER TABLE suppliers ADD COLUMN cloud_id TEXT;");
  }

  // Existing downloaded suppliers used their cloud ID as their local ID.
  // Preserve that relationship when migrating to the cloud_id structure.
  db.runSync(
    `UPDATE suppliers
   SET cloud_id = id
   WHERE cloud_id IS NULL
     AND sync_status = 'synced';`,
  );

  // Expense categories
  db.execSync(`
    CREATE TABLE IF NOT EXISTS expense_categories (
      id TEXT PRIMARY KEY,
      shop_id INTEGER NOT NULL,
      category_name TEXT NOT NULL,
      expense_type TEXT NOT NULL
        CHECK(expense_type IN ('business', 'personal')),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      sync_status TEXT NOT NULL DEFAULT 'synced',

      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_expense_categories_shop_id
    ON expense_categories(shop_id);
  `);

  // Expenses
  db.execSync(`
    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      shop_id INTEGER NOT NULL,
      category_id TEXT,
      title TEXT NOT NULL,
      description TEXT,
      amount_paisa INTEGER NOT NULL CHECK(amount_paisa >= 0),
      expense_type TEXT NOT NULL
        CHECK(expense_type IN ('business', 'personal')),
      expense_date TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      reference_number TEXT,
      created_by TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      sync_status TEXT NOT NULL DEFAULT 'synced',

      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE RESTRICT,
      FOREIGN KEY (category_id) REFERENCES expense_categories(id)
        ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_expenses_shop_date
    ON expenses(shop_id, expense_date);
  `);

  // Cached subscription information for offline access
  db.execSync(`
    CREATE TABLE IF NOT EXISTS subscription_cache (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      status TEXT NOT NULL,
      access_expires_at TEXT,
      has_eligible_pending_payment INTEGER NOT NULL DEFAULT 0,
      last_verified_at TEXT NOT NULL,
      offline_access_until TEXT
    );
  `);

  // Add cloud_id to existing customers table.
  const customerColumns = db.getAllSync<{ name: string }>(
    "PRAGMA table_info(customers);",
  );

  if (!customerColumns.some((column) => column.name === "cloud_id")) {
    db.execSync("ALTER TABLE customers ADD COLUMN cloud_id TEXT;");
  }

  db.execSync(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_cloud_id
  ON customers(shop_id, cloud_id)
  WHERE cloud_id IS NOT NULL;
`);
}

// Get all saved shops
export function getShops() {
  return db.getAllSync<Shop>("SELECT * FROM shops ORDER BY id DESC;");
}

// Get the shop saved on this device
export function getShop() {
  // First use the shop selected during the current login.
  if (activeLocalShopId !== null) {
    return (
      db.getFirstSync<Shop>("SELECT * FROM shops WHERE id = ? LIMIT 1;", [
        activeLocalShopId,
      ]) ?? null
    );
  }

  // Fallback for services called before login.
  return db.getFirstSync<Shop>("SELECT * FROM shops ORDER BY id ASC LIMIT 1;");
}

// Create a new shop
export function createShop(shopName: string, ownerName: string, phone: string) {
  const existingShop = getShop();

  if (existingShop) {
    throw new Error("A shop is already registered on this device.");
  }

  const cloudId = Crypto.randomUUID();
  const prefix = generateModelCodePrefix(shopName);

  const result = db.runSync(
    `INSERT INTO shops (
      cloud_id,
      shop_name,
      owner_name,
      phone,
      model_code_prefix,
      next_model_number,
      sync_status
    )
    VALUES (?, ?, ?, ?, ?, 1, 'pending');`,
    [cloudId, shopName, ownerName, phone, prefix],
  );

  return result.lastInsertRowId;
}

// Create or update a shop using its authenticated backend ID

export function saveAuthenticatedShop(
  cloudId: string,
  shopName: string,
  ownerName: string,
  phone: string | null,
  modelCodePrefix: string,
  email: string | null = null,
  address: string | null = null,
) {
  if (!cloudId.trim()) {
    throw new Error("Backend shop ID is required.");
  }

  const prefix = modelCodePrefix.trim() || generateModelCodePrefix(shopName);

  let localShopId = 0;

  db.withTransactionSync(() => {
    const existingShop = db.getFirstSync<Shop>(
      "SELECT * FROM shops WHERE cloud_id = ? LIMIT 1;",
      [cloudId],
    );

    if (existingShop) {
      localShopId = existingShop.id;

      // Preserve local changes that haven't synced yet
      if (existingShop.sync_status !== "pending") {
        db.runSync(
          `UPDATE shops
           SET shop_name = ?,
               owner_name = ?,
               phone = ?,
               email = ?,
               address = ?,
               model_code_prefix = ?,
               sync_status = 'synced'
           WHERE id = ?;`,
          [shopName, ownerName, phone, email, address, prefix, existingShop.id],
        );
      }
    } else {
      const result = db.runSync(
        `INSERT INTO shops (
          cloud_id,
          shop_name,
          owner_name,
          phone,
          email,
          address,
          model_code_prefix,
          next_model_number,
          sync_status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'synced');`,
        [cloudId, shopName, ownerName, phone, email, address, prefix],
      );

      localShopId = result.lastInsertRowId;
    }
  });

  activeLocalShopId = localShopId;

  return localShopId;
}

export function updateShop(
  shopId: number,
  shopName: string,
  ownerName: string,
  phone: string | null,
  email: string | null,
  address: string | null,
) {
  if (!shopName.trim()) {
    throw new Error("Shop name is required.");
  }

  db.withTransactionSync(() => {
    const result = db.runSync(
      `UPDATE shops
       SET shop_name = ?,
           owner_name = ?,
           phone = ?,
           email = ?,
           address = ?,
           sync_status = 'pending'
       WHERE id = ?;`,
      [
        shopName.trim(),
        ownerName.trim(),
        phone?.trim() || null,
        email?.trim() || null,
        address?.trim() || null,
        shopId,
      ],
    );

    if (result.changes === 0) {
      throw new Error("Shop not found.");
    }

    // Add shop to sync queue
    db.runSync(
      `INSERT INTO sync_queue (
        id,
        entity_type,
        entity_id,
        operation
      )
      VALUES (?, 'shops', ?, 'upsert')
      ON CONFLICT(entity_type, entity_id)
      DO UPDATE SET
        operation = 'upsert',
        created_at = CURRENT_TIMESTAMP,
        last_error = NULL;`,
      [Crypto.randomUUID(), String(shopId)],
    );
  });

  return getShop();
}

// Generate and reserve the next model number

export function generateNextModelNumber(): string {
  let modelNumber = "";

  db.withTransactionSync(() => {
    const shop = getShop();

    if (!shop) {
      throw new Error("No shop is registered on this device.");
    }

    const prefix = shop.model_code_prefix;

    if (!prefix) {
      throw new Error("Shop model code prefix is missing.");
    }

    // Read all existing model numbers for this shop.
    const existingInventory = db.getAllSync<{
      model_number: string;
    }>(
      `SELECT model_number
       FROM inventory_items
       WHERE shop_id = ?;`,
      [shop.id],
    );

    const existingNumbers = new Set(
      existingInventory.map((item) => item.model_number),
    );

    // Find the highest number already used with this shop's prefix.
    let highestUsedNumber = 0;

    for (const item of existingInventory) {
      const expectedPrefix = `${prefix}-`;

      if (!item.model_number.startsWith(expectedPrefix)) {
        continue;
      }

      const suffix = item.model_number.slice(expectedPrefix.length);

      if (!/^\d+$/.test(suffix)) {
        continue;
      }

      const numericValue = Number(suffix);

      if (Number.isSafeInteger(numericValue)) {
        highestUsedNumber = Math.max(highestUsedNumber, numericValue);
      }
    }

    // Repair a counter that is behind existing inventory.
    const savedNextNumber = Number(shop.next_model_number);

    let nextNumber = Math.max(
      Number.isSafeInteger(savedNextNumber) && savedNextNumber > 0
        ? savedNextNumber
        : 1,
      highestUsedNumber + 1,
    );

    // Ensure the generated model number is not already in use.
    do {
      modelNumber = `${prefix}-${String(nextNumber).padStart(6, "0")}`;
      if (existingNumbers.has(modelNumber)) {
        nextNumber++;
      } else {
        break;
      }
    } while (true);

    // Save the next available number for future purchases.
    db.runSync(
      `UPDATE shops
       SET next_model_number = ?
       WHERE id = ?;`,
      [nextNumber + 1, shop.id],
    );
  });

  return modelNumber;
}

// Delete all shop records (development/testing only)
export function deleteAllShops() {
  db.runSync("DELETE FROM shops;");
}

export function clearLocalDatabase() {
  try {
    // Disable foreign keys temporarily
    db.execSync("PRAGMA foreign_keys = OFF;");

    // Get all existing tables in the local SQLite database
    const tables = db.getAllSync<{ name: string }>(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table'
        AND name NOT LIKE 'sqlite_%';
    `);

    const existingTables = new Set(tables.map((table) => table.name));

    // Tables to clear, in a logical deletion order
    const tablesToClear = [
      "sync_queue",

      // Sales
      "sale_item_allocations",
      "sale_return_refunds",
      "sale_return_items",
      "sale_returns",
      "sale_items",
      "payments",
      "sales",

      // Purchases
      "purchase_items",
      "purchases",

      // Inventory
      "inventory_adjustments",
      "inventory_items",

      // Expenses
      "expenses",
      "expense_categories",

      // Other shop data
      "customers",
      "suppliers",
      "warranty_policies",
      "products",
      "categories",
      "shops",
      "subscription_cache",
    ];

    // Delete only from tables that actually exist
    for (const table of tablesToClear) {
      if (existingTables.has(table)) {
        db.runSync(`DELETE FROM "${table}";`);
        console.log(`Cleared table: ${table}`);
      }
    }

    // Re-enable foreign keys
    db.execSync("PRAGMA foreign_keys = ON;");

    console.log("Local SQLite database cleared successfully!");
  } catch (error) {
    // Always try to re-enable foreign keys
    db.execSync("PRAGMA foreign_keys = ON;");

    console.error("Failed to clear local SQLite database:", error);
    throw error;
  }
}

export type LocalSubscription = {
  id: number;
  status: string;
  access_expires_at: string | null;
  has_eligible_pending_payment: number;
  last_verified_at: string;
  offline_access_until: string | null;
};

export function getLocalSubscription(): LocalSubscription | null {
  return db.getFirstSync<LocalSubscription>(
    `SELECT * FROM subscription_cache WHERE id = 1;`,
  );
}

export function saveLocalSubscription(data: {
  status: string;
  accessExpiresAt: string | null;
  hasEligiblePendingPayment: boolean;
  offlineAccessUntil: string | null;
}) {
  db.runSync(
    `INSERT INTO subscription_cache (
      id,
      status,
      access_expires_at,
      has_eligible_pending_payment,
      last_verified_at,
      offline_access_until
    )
    VALUES (1, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      status = excluded.status,
      access_expires_at = excluded.access_expires_at,
      has_eligible_pending_payment =
        excluded.has_eligible_pending_payment,
      last_verified_at = excluded.last_verified_at,
      offline_access_until = excluded.offline_access_until;`,
    [
      data.status,
      data.accessExpiresAt,
      data.hasEligiblePendingPayment ? 1 : 0,
      new Date().toISOString(),
      data.offlineAccessUntil,
    ],
  );
}

export type LocalSupplier = {
  id: string;
  shop_id: number;
  cloud_id: string | null;
  supplier_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  sync_status: string;
};

export type SupplierInput = {
  supplier_name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
};

// Get all suppliers belonging to a shop
export function getLocalSuppliers(shopId: number): LocalSupplier[] {
  return db.getAllSync<LocalSupplier>(
    `SELECT *
     FROM suppliers
     WHERE shop_id = ?
     ORDER BY supplier_name COLLATE NOCASE ASC;`,
    [shopId],
  );
}

// Get one supplier
export function getLocalSupplier(
  shopId: number,
  supplierId: string,
): LocalSupplier | null {
  return db.getFirstSync<LocalSupplier>(
    `SELECT *
     FROM suppliers
     WHERE shop_id = ? AND id = ?
     LIMIT 1;`,
    [shopId, supplierId],
  );
}

// Add a supplier locally
export function addLocalSupplier(
  shopId: number,
  data: SupplierInput,
): LocalSupplier {
  const supplierName = data.supplier_name.trim();

  if (!supplierName) {
    throw new Error("Supplier name is required.");
  }

  const id = Crypto.randomUUID();

  db.withTransactionSync(() => {
    db.runSync(
      `INSERT INTO suppliers (
        id,
        shop_id,
        supplier_name,
        phone,
        email,
        address,
        notes,
        sync_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending');`,
      [
        id,
        shopId,
        supplierName,
        data.phone?.trim() || null,
        data.email?.trim() || null,
        data.address?.trim() || null,
        data.notes?.trim() || null,
      ],
    );

    db.runSync(
      `INSERT INTO sync_queue (
        id,
        entity_type,
        entity_id,
        operation
      )
      VALUES (?, 'suppliers', ?, 'upsert')
      ON CONFLICT(entity_type, entity_id)
      DO UPDATE SET
        operation = 'upsert',
        created_at = CURRENT_TIMESTAMP,
        last_error = NULL;`,
      [Crypto.randomUUID(), id],
    );
  });

  const supplier = getLocalSupplier(shopId, id);

  if (!supplier) {
    throw new Error("Could not retrieve the saved supplier.");
  }

  return supplier;
}

// Update a supplier locally
export function updateLocalSupplier(
  shopId: number,
  supplierId: string,
  data: SupplierInput,
): LocalSupplier {
  const supplierName = data.supplier_name.trim();

  if (!supplierName) {
    throw new Error("Supplier name is required.");
  }

  db.withTransactionSync(() => {
    const result = db.runSync(
      `UPDATE suppliers
       SET supplier_name = ?,
           phone = ?,
           email = ?,
           address = ?,
           notes = ?,
           updated_at = CURRENT_TIMESTAMP,
           sync_status = 'pending'
       WHERE id = ? AND shop_id = ?;`,
      [
        supplierName,
        data.phone?.trim() || null,
        data.email?.trim() || null,
        data.address?.trim() || null,
        data.notes?.trim() || null,
        supplierId,
        shopId,
      ],
    );

    if (result.changes === 0) {
      throw new Error("Supplier not found.");
    }

    db.runSync(
      `INSERT INTO sync_queue (
        id,
        entity_type,
        entity_id,
        operation
      )
      VALUES (?, 'suppliers', ?, 'upsert')
      ON CONFLICT(entity_type, entity_id)
      DO UPDATE SET
        operation = 'upsert',
        created_at = CURRENT_TIMESTAMP,
        last_error = NULL;`,
      [Crypto.randomUUID(), supplierId],
    );
  });

  const supplier = getLocalSupplier(shopId, supplierId);

  if (!supplier) {
    throw new Error("Could not retrieve the updated supplier.");
  }

  return supplier;
}
