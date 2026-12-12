import { db, getShop } from "@/database/database";
import * as Crypto from "expo-crypto";

export type Customer = {
  id: string;
  shop_id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  created_at: string;
  updated_at: string;
  sync_status: string;
  outstanding_balance_paisa: number;
  total_sales: number;
};

export function getCustomers(search = ""): Customer[] {
  const shop = getShop();

  if (!shop) {
    return [];
  }

  const searchTerm = `%${search.trim()}%`;

  return db.getAllSync<Customer>(
    `
    SELECT
      c.id,
      c.shop_id,
      c.name,
      c.phone,
      c.email,
      c.address,
      c.created_at,
      c.updated_at,
      c.sync_status,

      COALESCE(SUM(s.remaining_balance_paisa), 0)
        AS outstanding_balance_paisa,

      COUNT(s.id) AS total_sales

    FROM customers c

    LEFT JOIN sales s
      ON s.customer_id = c.id
      AND s.shop_id = c.shop_id
      AND COALESCE(s.status, '') != 'cancelled'

    WHERE c.shop_id = ?
      AND (
        c.name LIKE ?
        OR COALESCE(c.phone, '') LIKE ?
        OR COALESCE(c.email, '') LIKE ?
      )

    GROUP BY c.id

    ORDER BY c.name COLLATE NOCASE ASC;
    `,
    [shop.id, searchTerm, searchTerm, searchTerm],
  );
}

export function getCustomerById(customerId: string): Customer | null {
  const shop = getShop();

  if (!shop) {
    return null;
  }

  return (
    db.getFirstSync<Customer>(
      `
      SELECT
        c.id,
        c.shop_id,
        c.name,
        c.phone,
        c.email,
        c.address,
        c.created_at,
        c.updated_at,
        c.sync_status,

        COALESCE(SUM(s.remaining_balance_paisa), 0)
          AS outstanding_balance_paisa,

        COUNT(s.id) AS total_sales

      FROM customers c

      LEFT JOIN sales s
        ON s.customer_id = c.id
        AND s.shop_id = c.shop_id
        AND COALESCE(s.status, '') != 'cancelled'

      WHERE c.id = ?
        AND c.shop_id = ?

      GROUP BY c.id
      LIMIT 1;
      `,
      [customerId, shop.id],
    ) ?? null
  );
}

export function getCustomerSummary() {
  const shop = getShop();

  if (!shop) {
    return {
      totalCustomers: 0,
      outstandingBalancePaisa: 0,
    };
  }

  const result = db.getFirstSync<{
    total_customers: number;
    outstanding_balance_paisa: number;
  }>(
    `
    SELECT
      COUNT(DISTINCT c.id) AS total_customers,

      COALESCE(
        SUM(
          (
            SELECT COALESCE(SUM(s.remaining_balance_paisa), 0)
            FROM sales s
            WHERE s.customer_id = c.id
              AND s.shop_id = c.shop_id
              AND COALESCE(s.status, '') != 'cancelled'
          )
        ),
        0
      ) AS outstanding_balance_paisa

    FROM customers c
    WHERE c.shop_id = ?;
    `,
    [shop.id],
  );

  return {
    totalCustomers: result?.total_customers ?? 0,
    outstandingBalancePaisa: result?.outstanding_balance_paisa ?? 0,
  };
}

export function createCustomer(data: {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
}) {
  const shop = getShop();

  if (!shop) {
    throw new Error("No shop is registered on this device.");
  }

  const name = data.name.trim();

  if (!name) {
    throw new Error("Customer name is required.");
  }

  const id = Crypto.randomUUID();

  db.withTransactionSync(() => {
    db.runSync(
      `
      INSERT INTO customers (
        id,
        shop_id,
        name,
        phone,
        email,
        address,
        sync_status
      )
      VALUES (?, ?, ?, ?, ?, ?, 'pending');
      `,
      [
        id,
        shop.id,
        name,
        data.phone?.trim() || null,
        data.email?.trim().toLowerCase() || null,
        data.address?.trim() || null,
      ],
    );

    db.runSync(
      `
      INSERT INTO sync_queue (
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
        last_error = NULL;
      `,
      [Crypto.randomUUID(), id],
    );
  });

  return getCustomerById(id);
}

export type CustomerSale = {
  id: string;
  sale_number: string;
  local_sale_number: string | null;
  sale_date: string;
  total_amount_paisa: number;
  paid_amount_paisa: number;
  remaining_balance_paisa: number;
  status: string;
  sync_status: string;
};

export function getCustomerSales(customerId: string): CustomerSale[] {
  const shop = getShop();

  if (!shop) {
    return [];
  }

  return db.getAllSync<CustomerSale>(
    `
    SELECT
      id,
      sale_number,
      local_sale_number,
      sale_date,
      total_amount_paisa,
      paid_amount_paisa,
      remaining_balance_paisa,
      status,
      sync_status
    FROM sales
    WHERE customer_id = ?
      AND shop_id = ?
    ORDER BY sale_date DESC, created_at DESC;
    `,
    [customerId, shop.id],
  );
}

export type OfflinePaymentMethod =
  | "cash"
  | "bank_transfer"
  | "easypaisa"
  | "jazzcash"
  | "other";

export function recordOfflineSalePayment(data: {
  saleId: string;
  amountPaisa: number;
  paymentMethod: OfflinePaymentMethod;
  referenceNumber?: string;
  notes?: string;
}) {
  const shop = getShop();

  if (!shop) {
    throw new Error("No shop is registered on this device.");
  }

  if (!Number.isSafeInteger(data.amountPaisa) || data.amountPaisa <= 0) {
    throw new Error("Enter a valid payment amount.");
  }

  const paymentId = Crypto.randomUUID();

  db.withTransactionSync(() => {
    const sale = db.getFirstSync<{
      id: string;
      remaining_balance_paisa: number;
      paid_amount_paisa: number;
      settled_amount_paisa: number;
      status: string;
    }>(
      `
      SELECT
        id,
        remaining_balance_paisa,
        paid_amount_paisa,
        settled_amount_paisa,
        status
      FROM sales
      WHERE id = ?
        AND shop_id = ?
      LIMIT 1;
      `,
      [data.saleId, shop.id],
    );

    if (!sale) {
      throw new Error("Sale not found.");
    }

    if (sale.status !== "completed") {
      throw new Error("Payment can only be received for a completed sale.");
    }

    if (data.amountPaisa > sale.remaining_balance_paisa) {
      throw new Error("Payment cannot exceed the remaining balance.");
    }

    db.runSync(
      `
      INSERT INTO payments (
        id,
        sale_id,
        amount_paisa,
        payment_method,
        payment_date,
        reference_number,
        notes,
        sync_status
      )
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, 'pending');
      `,
      [
        paymentId,
        data.saleId,
        data.amountPaisa,
        data.paymentMethod,
        data.referenceNumber?.trim() || null,
        data.notes?.trim() || null,
      ],
    );

    db.runSync(
      `
      UPDATE sales
      SET
        paid_amount_paisa = paid_amount_paisa + ?,
        remaining_balance_paisa = remaining_balance_paisa - ?,
        settled_amount_paisa = settled_amount_paisa + ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND shop_id = ?;
      `,
      [
        data.amountPaisa,
        data.amountPaisa,
        data.amountPaisa,
        data.saleId,
        shop.id,
      ],
    );

    db.runSync(
      `
      INSERT INTO sync_queue (
        id,
        entity_type,
        entity_id,
        operation
      )
      VALUES (?, 'payments', ?, 'upsert')
      ON CONFLICT(entity_type, entity_id)
      DO UPDATE SET
        operation = 'upsert',
        created_at = CURRENT_TIMESTAMP,
        last_error = NULL;
      `,
      [Crypto.randomUUID(), paymentId],
    );
  });

  return paymentId;
}
