import * as SecureStore from "expo-secure-store";
import { API_URL } from "@/services/auth";
import { db, getShop } from "@/database/database";

const PAGE_LIMIT = 100;

type CloudSale = {
  id: string;
  sale_number: string;
  sale_date: string;
  subtotal?: number | string;
  discount?: number | string;
  tax?: number | string;
  total_amount?: number | string;
  status?: string;
  notes?: string;

  customer_id?: string | null;
  customer_name?: string | null;
  phone?: string | null;
  customer_email?: string | null;
  customer_address?: string | null;

  paid_amount?: number | string;
  exchange_credit_amount?: number | string;
  balance_adjusted_amount?: number | string;
  settled_amount?: number | string;
  remaining_balance?: number | string;

  returned_sale_amount?: number | string;
  returned_discount?: number | string;
  returned_good_cost?: number | string;

  actual_total_cost?: number | string;
  actual_gross_profit?: number | string;
  actual_profit?: number | string;

  return_status?: string | null;
  returned_item_count?: number;
  total_item_count?: number;
  created_at?: string;
  updated_at?: string;
};

type CloudSaleItem = {
  id: string;
  type?: string;
  inventory_item_id?: string | null;
  model_number?: string | null;
  product_name: string;
  quantity: number;
  unit_sale_price?: number | string;
  unit_cost_price?: number | string;
};

type CloudPayment = {
  id: string;
  amount: number | string;
  payment_method?: string;
  payment_date?: string;
  reference_number?: string | null;
  notes?: string | null;
};

type SaleDetails = {
  sale: CloudSale;
  items: CloudSaleItem[];
  payments: CloudPayment[];
};

function toPaisa(value: unknown): number {
  const amount = Number(value ?? 0);

  if (!Number.isFinite(amount)) {
    return 0;
  }

  return Math.round(amount * 100);
}

function getAuthenticatedShopId(): number {
  const shop = getShop();

  if (!shop) {
    throw new Error(
      "Local shop not found. Please log in and save shop information first.",
    );
  }

  return shop.id;
}

async function apiGet<T>(endpoint: string): Promise<T> {
  const token = await SecureStore.getItemAsync("accessToken");

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-client-type": "mobile",
    },
  });

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Failed to download sales data.");
  }

  return result;
}

function hasPendingChanges(saleId: string): boolean {
  const pendingSale = db.getFirstSync<{ id: string }>(
    `SELECT id
     FROM sales
     WHERE id = ?
       AND sync_status = 'pending'
     LIMIT 1;`,
    [saleId],
  );

  const queuedSale = db.getFirstSync<{ id: string }>(
    `SELECT id
     FROM sync_queue
     WHERE (
       entity_id = ?
       AND entity_type IN ('sales', 'sale_items')
     )
     OR (
       entity_type = 'payments'
       AND entity_id IN (
         SELECT id
         FROM payments
         WHERE sale_id = ?
       )
     )
     LIMIT 1;`,
    [saleId, saleId],
  );

  const pendingItem = db.getFirstSync<{ id: string }>(
    `SELECT id
     FROM sale_items
     WHERE sale_id = ?
       AND sync_status = 'pending'
     LIMIT 1;`,
    [saleId],
  );

  const pendingPayment = db.getFirstSync<{ id: string }>(
    `SELECT id
     FROM payments
     WHERE sale_id = ?
       AND sync_status = 'pending'
     LIMIT 1;`,
    [saleId],
  );

  return Boolean(pendingSale || queuedSale || pendingItem || pendingPayment);
}

function getLocalCustomerId(
  cloudCustomerId: string,
  localShopId: number,
): string | null {
  const customer = db.getFirstSync<{ id: string }>(
    `SELECT id
     FROM customers
     WHERE shop_id = ?
       AND (
         cloud_id = ?
         OR id = ?
       )
     ORDER BY
       CASE WHEN cloud_id = ? THEN 0 ELSE 1 END
     LIMIT 1;`,
    [localShopId, cloudCustomerId, cloudCustomerId, cloudCustomerId],
  );

  return customer?.id ?? null;
}

function saveSale(
  sale: CloudSale,
  items: CloudSaleItem[],
  payments: CloudPayment[],
  localShopId: number,
): boolean {
  let saved = false;

  db.withTransactionSync(() => {
    // Make sure this backend sale ID does not belong to another shop.
    const saleWithSameCloudId = db.getFirstSync<{
      id: string;
      shop_id: number;
    }>(
      `SELECT id, shop_id
       FROM sales
       WHERE id = ?
          OR cloud_id = ?
       LIMIT 1;`,
      [sale.id, sale.id],
    );

    if (saleWithSameCloudId && saleWithSameCloudId.shop_id !== localShopId) {
      throw new Error(
        `Sale ${sale.sale_number} already exists under another local shop. It was not overwritten.`,
      );
    }

    // Find an existing local sale using its cloud ID,
    // backend ID, or sale number.
    const existingSale = db.getFirstSync<{
      id: string;
      shop_id: number;
    }>(
      `SELECT id, shop_id
       FROM sales
       WHERE shop_id = ?
         AND (
           cloud_id = ?
           OR id = ?
           OR sale_number = ?
         )
       ORDER BY
         CASE
           WHEN cloud_id = ? THEN 0
           WHEN id = ? THEN 1
           ELSE 2
         END
       LIMIT 1;`,
      [localShopId, sale.id, sale.id, sale.sale_number, sale.id, sale.id],
    );

    // Preserve the existing local UUID.
    // For a new downloaded sale, use the cloud ID as its local ID.
    const localSaleId = existingSale?.id ?? sale.id;

    // Never overwrite local changes or pending payments.
    if (hasPendingChanges(localSaleId)) {
      return;
    }

    // Resolve the backend customer ID to the local customer ID.
    let localCustomerId: string | null = null;

    if (sale.customer_id) {
      localCustomerId = getLocalCustomerId(sale.customer_id, localShopId);

      if (!localCustomerId) {
        console.log("MISSING CUSTOMER DURING SALES DOWNLOAD:", {
          customerId: sale.customer_id,
          customerName: sale.customer_name,
          localShopId,
        });

        throw new Error(
          `Customer "${sale.customer_name ?? sale.customer_id}" was not found locally.`,
        );
      }
    }

    // Remove previously downloaded child records.
    // Pending local changes were checked above.
    db.runSync(`DELETE FROM sale_items WHERE sale_id = ?`, [localSaleId]);

    db.runSync(`DELETE FROM payments WHERE sale_id = ?`, [localSaleId]);

    // Save the sale while preserving its local ID.
    // The backend ID is stored separately in cloud_id.
    db.runSync(
      `INSERT INTO sales (
        id,
        cloud_id,
        shop_id,
        customer_id,
        sale_number,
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
        exchange_credit_amount_paisa,
        balance_adjusted_amount_paisa,
        settled_amount_paisa,
        remaining_balance_paisa,
        returned_sale_amount_paisa,
        returned_discount_paisa,
        returned_good_cost_paisa,
        actual_total_cost_paisa,
        actual_gross_profit_paisa,
        actual_profit_paisa,
        return_status,
        returned_item_count,
        total_item_count,
        status,
        notes,
        created_at,
        updated_at,
        sync_status
) VALUES (
  ?, ?, ?, ?, ?, ?, ?, ?,
  ?, ?, ?, ?, ?, ?, ?, ?,
  ?, ?, ?, ?, ?, ?, ?, ?,
  ?, ?, ?, ?, ?, ?, ?, ?, 'synced'
)
      ON CONFLICT(id) DO UPDATE SET
        cloud_id = excluded.cloud_id,
        shop_id = excluded.shop_id,
        customer_id = excluded.customer_id,
        sale_number = excluded.sale_number,
        sale_date = excluded.sale_date,
        customer_name = excluded.customer_name,
        customer_phone = excluded.customer_phone,
        customer_email = excluded.customer_email,
        customer_address = excluded.customer_address,
        subtotal_paisa = excluded.subtotal_paisa,
        discount_paisa = excluded.discount_paisa,
        tax_paisa = excluded.tax_paisa,
        total_amount_paisa = excluded.total_amount_paisa,
        paid_amount_paisa = excluded.paid_amount_paisa,
        exchange_credit_amount_paisa = excluded.exchange_credit_amount_paisa,
        balance_adjusted_amount_paisa = excluded.balance_adjusted_amount_paisa,
        settled_amount_paisa = excluded.settled_amount_paisa,
        remaining_balance_paisa = excluded.remaining_balance_paisa,
        returned_sale_amount_paisa = excluded.returned_sale_amount_paisa,
        returned_discount_paisa = excluded.returned_discount_paisa,
        returned_good_cost_paisa = excluded.returned_good_cost_paisa,
        actual_total_cost_paisa = excluded.actual_total_cost_paisa,
        actual_gross_profit_paisa = excluded.actual_gross_profit_paisa,
        actual_profit_paisa = excluded.actual_profit_paisa,
        return_status = excluded.return_status,
        returned_item_count = excluded.returned_item_count,
        total_item_count = excluded.total_item_count,
        status = excluded.status,
        notes = excluded.notes,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at,
        sync_status = 'synced';`,
      [
        localSaleId,
        sale.id,
        localShopId,
        localCustomerId,
        sale.sale_number,
        sale.sale_date,
        sale.customer_name ?? null,
        sale.phone ?? null,
        sale.customer_email ?? null,
        sale.customer_address ?? null,
        toPaisa(sale.subtotal),
        toPaisa(sale.discount),
        toPaisa(sale.tax),
        toPaisa(sale.total_amount),
        toPaisa(sale.paid_amount),
        toPaisa(sale.exchange_credit_amount),
        toPaisa(sale.balance_adjusted_amount),
        toPaisa(sale.settled_amount),
        toPaisa(sale.remaining_balance),
        toPaisa(sale.returned_sale_amount),
        toPaisa(sale.returned_discount),
        toPaisa(sale.returned_good_cost),
        toPaisa(sale.actual_total_cost),
        toPaisa(sale.actual_gross_profit),
        toPaisa(sale.actual_profit),
        sale.return_status ?? null,
        sale.returned_item_count ?? 0,
        sale.total_item_count ?? 0,
        sale.status ?? null,
        sale.notes ?? null,
        sale.created_at ?? sale.sale_date,
        sale.updated_at ?? sale.sale_date,
      ],
    );

    // Save downloaded sale items using the local sale ID.
    for (const item of items) {
      db.runSync(
        `INSERT OR REPLACE INTO sale_items (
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
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')`,
        [
          item.id,
          localSaleId,
          item.inventory_item_id ?? null,
          item.model_number ?? null,
          item.product_name,
          item.type ?? null,
          item.quantity,
          toPaisa(item.unit_sale_price),
          toPaisa(item.unit_cost_price),
        ],
      );
    }

    // Save downloaded payment history using the local sale ID.
    for (const payment of payments) {
      db.runSync(
        `INSERT OR REPLACE INTO payments (
          id,
          sale_id,
          amount_paisa,
          payment_method,
          payment_date,
          reference_number,
          notes,
          sync_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'synced')`,
        [
          payment.id,
          localSaleId,
          toPaisa(payment.amount),
          payment.payment_method ?? null,
          payment.payment_date ?? null,
          payment.reference_number ?? null,
          payment.notes ?? null,
        ],
      );
    }

    saved = true;
  });

  return saved;
}

export async function downloadSales() {
  try {
    const localShopId = getAuthenticatedShopId();

    let currentPage = 1;
    let totalPages = 1;
    let downloaded = 0;
    let skipped = 0;

    do {
      const listResult = await apiGet<{
        data: CloudSale[];
        pagination: {
          totalPages: number;
        };
      }>(`/sales?page=${currentPage}&limit=${PAGE_LIMIT}`);

      totalPages = listResult.pagination.totalPages;

      for (const listedSale of listResult.data) {
        const detailResult = await apiGet<{
          data: SaleDetails;
        }>(`/sales/${listedSale.id}`);

        const { sale, items, payments } = detailResult.data;

        const wasSaved = saveSale(sale, items, payments, localShopId);

        if (wasSaved) {
          downloaded++;
        } else {
          skipped++;
        }
      }

      currentPage++;
    } while (currentPage <= totalPages);

    return {
      success: true,
      downloaded,
      skipped,
      message: `${downloaded} sales downloaded, ${skipped} pending local sales skipped.`,
    };
  } catch (error) {
    console.error("Sales download failed:", error);
    throw error;
  }
}
