import { db, getShop } from "@/database/database";
import { API_URL, getToken } from "@/services/auth";

// Pending sale queue record
type PendingSale = {
  id: string;
  entity_id: string;
  attempts: number;
};

// Pending payment queue record
type PendingPayment = {
  id: string;
  entity_id: string;
  attempts: number;
};

// Local sale
type LocalSale = {
  cloud_id: string | null;
  id: string;
  shop_id: number;
  customer_id: string | null;
  sale_number: string;
  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  customer_address: string | null;
  subtotal_paisa: number;
  discount_paisa: number;
  tax_paisa: number;
  total_amount_paisa: number;
  notes: string | null;
};

// Local sale item
type LocalSaleItem = {
  id: string;
  inventory_item_id: string | null;
  model_number: string;
  product_name: string;
  quantity: number;
  unit_sale_price_paisa: number;
};

// Local payment
type LocalPayment = {
  id: string;
  sale_id: string;
  amount_paisa: number;
  payment_method: string;
  reference_number: string | null;
  notes: string | null;
};

// Local customer
type LocalCustomer = {
  id: string;
  cloud_id: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
};

// Backend sale response
type CloudSaleResponse = {
  success: boolean;
  message: string;
  data: {
    sale_id: string;
    sale_number: string;
    sale_date: string;
    customer_id: string | null;
    subtotal: number;
    discount: number;
    tax: number;
    total_amount: number;
    paid_amount: number;
    remaining_balance: number;
    items_sold?: number;
  };
};

// Backend payment response
type CloudPaymentResponse = {
  success: boolean;
  message: string;
  data?: {
    payment_id?: string;
  };
};

// Convert paisa to rupees
function paisaToRupees(amount: number): number {
  return Number((amount / 100).toFixed(2));
}

// Map mobile payment methods to backend payment methods
function getCloudPaymentMethod(method: string) {
  if (method === "bank_transfer") {
    return "bank";
  }

  const allowedMethods = ["cash", "bank", "easypaisa", "jazzcash", "other"];

  if (!allowedMethods.includes(method)) {
    throw new Error(`Unsupported payment method: ${method}`);
  }

  return method;
}

// Synchronize pending sales with PostgreSQL
export async function syncSales() {
  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  const pendingSales = db.getAllSync<PendingSale>(
    `SELECT id, entity_id, attempts
     FROM sync_queue
     WHERE entity_type = 'sales'
       AND operation = 'upsert'
     ORDER BY created_at ASC;`,
  );

  let synced = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const queueItem of pendingSales) {
    try {
      // Get the local sale
      const sale = db.getFirstSync<LocalSale>(
        `SELECT *
         FROM sales
         WHERE id = ?
           AND shop_id = ?;`,
        [queueItem.entity_id, shop.id],
      );

      // Remove queue entry if the local sale no longer exists
      if (!sale) {
        db.runSync(
          `DELETE FROM sync_queue
           WHERE id = ?;`,
          [queueItem.id],
        );

        continue;
      }

      // Get all furniture items belonging to this sale
      const saleItems = db.getAllSync<LocalSaleItem>(
        `SELECT
           id,
           inventory_item_id,
           model_number,
           product_name,
           quantity,
           unit_sale_price_paisa
         FROM sale_items
         WHERE sale_id = ?
         ORDER BY created_at ASC;`,
        [sale.id],
      );

      if (saleItems.length === 0) {
        throw new Error("Sale has no furniture items.");
      }

      // Each selected physical item is sent separately.
      // This preserves its individual selling price.
      const cloudItems = saleItems.map((item) => ({
        model_number: item.model_number,
        quantity: item.quantity,
        unit_sale_price: paisaToRupees(item.unit_sale_price_paisa),
      }));

      // Resolve the customer ID.
      // Customer sync runs before sales in the manual sync flow.
      let customerId: string | undefined;

      let customerDetails:
        | {
            customer_name: string;
            phone?: string;
            email?: string;
            address?: string;
          }
        | undefined;

      if (sale.customer_id) {
        const customer = db.getFirstSync<LocalCustomer>(
          `SELECT id, cloud_id, name, phone, email, address
           FROM customers
           WHERE id = ?
             AND shop_id = ?;`,
          [sale.customer_id, shop.id],
        );

        if (customer?.cloud_id) {
          customerId = customer.cloud_id;
        } else if (customer) {
          // Fallback if customer synchronization has not completed
          customerDetails = {
            customer_name: customer.name,
            phone: customer.phone || undefined,
            email: customer.email || undefined,
            address: customer.address || undefined,
          };
        } else if (sale.customer_name) {
          customerDetails = {
            customer_name: sale.customer_name,
            phone: sale.customer_phone || undefined,
            email: sale.customer_email || undefined,
            address: sale.customer_address || undefined,
          };
        } else {
          throw new Error("Sale customer could not be found.");
        }
      }

      // Get the initial payment, if one exists
      const payment = db.getFirstSync<LocalPayment>(
        `SELECT
           id,
           sale_id,
           amount_paisa,
           payment_method,
           reference_number,
           notes
         FROM payments
         WHERE sale_id = ?
         ORDER BY created_at ASC
         LIMIT 1;`,
        [sale.id],
      );

      // Prepare the backend request
      const requestBody = {
        client_request_id: sale.id,

        ...(customerId ? { customer_id: customerId } : {}),
        ...(customerDetails ? { customer: customerDetails } : {}),

        items: cloudItems,

        discount: paisaToRupees(sale.discount_paisa),
        tax: paisaToRupees(sale.tax_paisa),

        ...(payment && payment.amount_paisa > 0
          ? {
              payment: {
                amount: paisaToRupees(payment.amount_paisa),
                payment_method: getCloudPaymentMethod(payment.payment_method),
                reference_number: payment.reference_number || undefined,
                notes: payment.notes || undefined,
              },
            }
          : {}),

        notes: sale.notes || undefined,
      };

      // Send sale to PostgreSQL
      const response = await fetch(`${API_URL}/sales`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "x-client-type": "mobile",
        },
        body: JSON.stringify(requestBody),
      });

      const result: CloudSaleResponse = await response.json();

      if (
        !response.ok ||
        !result.success ||
        !result.data?.sale_number ||
        !result.data?.sale_id
      ) {
        throw new Error(result.message || "Could not synchronize sale.");
      }

      // Save successful synchronization locally
      db.withTransactionSync(() => {
        // Save cloud sale ID, sale number, and sync status
        db.runSync(
          `UPDATE sales
           SET cloud_id = ?,
               sale_number = ?,
               local_sale_number = COALESCE(local_sale_number, ?),
               sync_status = 'synced',
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?
             AND shop_id = ?;`,
          [
            result.data.sale_id,
            result.data.sale_number,
            sale.sale_number,
            sale.id,
            shop.id,
          ],
        );

        // Mark sale items as synchronized
        db.runSync(
          `UPDATE sale_items
           SET sync_status = 'synced'
           WHERE sale_id = ?;`,
          [sale.id],
        );

        // Mark initial payment as synchronized.
        // It was already included in the sale creation request.
        // Additional payments will be uploaded separately.
        if (payment) {
          db.runSync(
            `UPDATE payments
             SET sync_status = 'synced'
             WHERE id = ?
               AND sale_id = ?;`,
            [payment.id, sale.id],
          );

          // Remove the initial payment queue entry
          db.runSync(
            `DELETE FROM sync_queue
             WHERE entity_type = 'payments'
               AND entity_id = ?;`,
            [payment.id],
          );
        }

        // The backend also marks these inventory items as sold.
        // Keep their local status and mark them synchronized.
        for (const item of saleItems) {
          if (item.inventory_item_id) {
            db.runSync(
              `UPDATE inventory_items
               SET sync_status = 'synced'
               WHERE id = ?
                 AND shop_id = ?;`,
              [item.inventory_item_id, shop.id],
            );
          }
        }

        // Remove only this sale's queue entry
        db.runSync(
          `DELETE FROM sync_queue
           WHERE id = ?
             AND entity_type = 'sales'
             AND entity_id = ?;`,
          [queueItem.id, sale.id],
        );
      });

      synced++;
    } catch (error) {
      failed++;

      const errorMessage =
        error instanceof Error ? error.message : "Unknown sync error.";

      errors.push(`${queueItem.entity_id}: ${errorMessage}`);

      // Keep failed sale in queue for a future retry
      db.runSync(
        `UPDATE sync_queue
         SET attempts = attempts + 1,
             last_error = ?
         WHERE id = ?;`,
        [errorMessage, queueItem.id],
      );

      console.error(`Sale sync failed (${queueItem.entity_id}):`, errorMessage);
    }
  }

  return {
    success: failed === 0,
    synced,
    failed,
    errors,
    message:
      failed === 0
        ? `${synced} sale(s) synchronized successfully.`
        : `${synced} sale(s) synchronized, ${failed} failed.`,
  };
}

// Synchronize additional pending payments with PostgreSQL
export async function syncPayments() {
  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token not found.");
  }

  // Get pending payment queue records
  const pendingPayments = db.getAllSync<PendingPayment>(
    `SELECT id, entity_id, attempts
     FROM sync_queue
     WHERE entity_type = 'payments'
       AND operation = 'upsert'
     ORDER BY created_at ASC;`,
  );

  let synced = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const queueItem of pendingPayments) {
    try {
      // Get the local payment and verify that it belongs
      // to a sale in the currently active shop.
      const payment = db.getFirstSync<LocalPayment>(
        `SELECT
           p.id,
           p.sale_id,
           p.amount_paisa,
           p.payment_method,
           p.reference_number,
           p.notes
         FROM payments p
         INNER JOIN sales s
           ON s.id = p.sale_id
         WHERE p.id = ?
           AND s.shop_id = ?
         LIMIT 1;`,
        [queueItem.entity_id, shop.id],
      );

      // Remove the queue entry if the local payment no longer exists
      if (!payment) {
        db.runSync(
          `DELETE FROM sync_queue
           WHERE id = ?
             AND entity_type = 'payments';`,
          [queueItem.id],
        );

        continue;
      }

      // Get the associated local sale
      const sale = db.getFirstSync<LocalSale>(
        `SELECT *
         FROM sales
         WHERE id = ?
           AND shop_id = ?
         LIMIT 1;`,
        [payment.sale_id, shop.id],
      );

      // The sale must have a cloud ID before
      // its additional payments can be uploaded.
      if (!sale || !sale.cloud_id) {
        throw new Error("The associated sale has not synchronized yet.");
      }

      // Upload the payment to the backend
      const response = await fetch(
        `${API_URL}/sales/${encodeURIComponent(sale.cloud_id)}/payments`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            "x-client-type": "mobile",
          },
          body: JSON.stringify({
            amount: paisaToRupees(payment.amount_paisa),

            payment_method: getCloudPaymentMethod(payment.payment_method),

            reference_number: payment.reference_number || undefined,

            notes: payment.notes || undefined,

            // Reuse the local UUID for safe retries
            client_request_id: payment.id,
          }),
        },
      );

      const result: CloudPaymentResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not synchronize payment.");
      }

      // Mark payment as synchronized only after
      // receiving confirmation from the backend.
      db.withTransactionSync(() => {
        db.runSync(
          `UPDATE payments
           SET sync_status = 'synced'
           WHERE id = ?
             AND sale_id = ?;`,
          [payment.id, payment.sale_id],
        );

        // Remove only this payment's queue entry
        db.runSync(
          `DELETE FROM sync_queue
           WHERE id = ?
             AND entity_type = 'payments'
             AND entity_id = ?;`,
          [queueItem.id, payment.id],
        );
      });

      synced++;
    } catch (error) {
      failed++;

      const errorMessage =
        error instanceof Error
          ? error.message
          : "Unknown payment synchronization error.";

      errors.push(`${queueItem.entity_id}: ${errorMessage}`);

      // Preserve the queue entry for a future retry
      db.runSync(
        `UPDATE sync_queue
         SET attempts = attempts + 1,
             last_error = ?
         WHERE id = ?;`,
        [errorMessage, queueItem.id],
      );

      console.error(
        `Payment sync failed (${queueItem.entity_id}):`,
        errorMessage,
      );
    }
  }

  return {
    success: failed === 0,
    synced,
    failed,
    errors,
    message:
      failed === 0
        ? `${synced} payment(s) synchronized successfully.`
        : `${synced} payment(s) synchronized, ${failed} failed.`,
  };
}
