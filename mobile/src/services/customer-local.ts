import * as Crypto from "expo-crypto";
import { db } from "@/database/database";

export type LocalCustomer = {
  id: string;
  shop_id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  created_at: string;
  updated_at: string;
  sync_status: string;
};

// Get all customers for the current shop
export function getLocalCustomers(shopId: number): LocalCustomer[] {
  return db.getAllSync<LocalCustomer>(
    `SELECT *
     FROM customers
     WHERE shop_id = ?
     ORDER BY name COLLATE NOCASE ASC;`,
    [shopId],
  );
}

// Search customers by name or phone
export function searchLocalCustomers(
  shopId: number,
  search: string,
): LocalCustomer[] {
  const keyword = `%${search.trim()}%`;

  return db.getAllSync<LocalCustomer>(
    `SELECT *
     FROM customers
     WHERE shop_id = ?
       AND (name LIKE ? OR phone LIKE ?)
     ORDER BY name COLLATE NOCASE ASC
     LIMIT 50;`,
    [shopId, keyword, keyword],
  );
}

// Add a new customer
export function addLocalCustomer(
  shopId: number,
  data: {
    name: string;
    phone?: string;
    email?: string;
    address?: string;
  },
): LocalCustomer {
  const name = data.name.trim();

  if (!name) {
    throw new Error("Customer name is required.");
  }

  const id = Crypto.randomUUID();

  db.withTransactionSync(() => {
    db.runSync(
      `INSERT INTO customers (
        id,
        shop_id,
        name,
        phone,
        email,
        address,
        sync_status
      )
      VALUES (?, ?, ?, ?, ?, ?, 'pending');`,
      [
        id,
        shopId,
        name,
        data.phone?.trim() || null,
        data.email?.trim() || null,
        data.address?.trim() || null,
      ],
    );

    db.runSync(
      `INSERT INTO sync_queue (
        id,
        entity_type,
        entity_id,
        operation
      )
      VALUES (?, 'customers', ?, 'upsert')
      ON CONFLICT(entity_type, entity_id)
      DO UPDATE SET
        operation = 'upsert',
        created_at = CURRENT_TIMESTAMP,
        last_error = NULL;`,
      [Crypto.randomUUID(), id],
    );
  });

  const customer = db.getFirstSync<LocalCustomer>(
    "SELECT * FROM customers WHERE id = ?;",
    [id],
  );

  if (!customer) {
    throw new Error("Customer could not be saved.");
  }

  return customer;
}

// Update an existing customer
export function updateLocalCustomer(
  customerId: string,
  data: {
    name: string;
    phone?: string;
    email?: string;
    address?: string;
  },
): LocalCustomer {
  const name = data.name.trim();

  if (!name) {
    throw new Error("Customer name is required.");
  }

  db.withTransactionSync(() => {
    const result = db.runSync(
      `UPDATE customers
       SET name = ?,
           phone = ?,
           email = ?,
           address = ?,
           updated_at = CURRENT_TIMESTAMP,
           sync_status = 'pending'
       WHERE id = ?;`,
      [
        name,
        data.phone?.trim() || null,
        data.email?.trim() || null,
        data.address?.trim() || null,
        customerId,
      ],
    );

    if (result.changes === 0) {
      throw new Error("Customer not found.");
    }

    db.runSync(
      `INSERT INTO sync_queue (
        id,
        entity_type,
        entity_id,
        operation
      )
      VALUES (?, 'customers', ?, 'upsert')
      ON CONFLICT(entity_type, entity_id)
      DO UPDATE SET
        operation = 'upsert',
        created_at = CURRENT_TIMESTAMP,
        last_error = NULL;`,
      [Crypto.randomUUID(), customerId],
    );
  });

  const customer = db.getFirstSync<LocalCustomer>(
    "SELECT * FROM customers WHERE id = ?;",
    [customerId],
  );

  if (!customer) {
    throw new Error("Customer could not be loaded.");
  }

  return customer;
}
