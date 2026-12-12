import { db, getShop } from "@/database/database";
import { API_URL, getToken } from "@/services/auth";

type CloudExpense = {
  id: string;
  title: string;
  description: string | null;
  amount: number | string;
  expense_type: "business" | "personal";
  expense_date: string;
  payment_method: string;
  reference_number: string | null;
  created_at: string;
  category_id: string | null;
};

type ApiResponse = {
  success: boolean;
  message?: string;
  data: CloudExpense[];
  pagination?: {
    totalPages?: number;
    total_pages?: number;
  };
};

function toPaisa(value: number | string): number {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    throw new Error("Invalid expense amount received from server.");
  }

  return Math.round(amount * 100);
}

function hasPendingChange(entityType: string, entityId: string): boolean {
  const result = db.getFirstSync<{ id: string }>(
    `SELECT id
     FROM sync_queue
     WHERE entity_type = ?
       AND entity_id = ?
     LIMIT 1;`,
    [entityType, entityId],
  );

  return Boolean(result);
}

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

export async function downloadExpenses() {
  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  let page = 1;
  let totalPages = 1;

  let downloaded = 0;
  let skipped = 0;

  do {
    const response = await apiGet<ApiResponse>(
      `/expenses?page=${page}&limit=100`,
    );

    totalPages =
      response.pagination?.totalPages ?? response.pagination?.total_pages ?? 1;

    db.withTransactionSync(() => {
      for (const expense of response.data) {
        // Preserve pending local changes.
        const pendingChange = hasPendingChange("expenses", expense.id);

        const localExpense = db.getFirstSync<{
          sync_status: string;
        }>(
          `SELECT sync_status
           FROM expenses
           WHERE id = ? AND shop_id = ?
           LIMIT 1;`,
          [expense.id, shop.id],
        );

        if (pendingChange || localExpense?.sync_status === "pending") {
          skipped++;
          continue;
        }

        db.runSync(
          `INSERT INTO expenses (
            id,
            shop_id,
            category_id,
            title,
            description,
            amount_paisa,
            expense_type,
            expense_date,
            payment_method,
            reference_number,
            created_at,
            updated_at,
            sync_status
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')

          ON CONFLICT(id) DO UPDATE SET
            category_id = excluded.category_id,
            title = excluded.title,
            description = excluded.description,
            amount_paisa = excluded.amount_paisa,
            expense_type = excluded.expense_type,
            expense_date = excluded.expense_date,
            payment_method = excluded.payment_method,
            reference_number = excluded.reference_number,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at,
            sync_status = 'synced'

          WHERE expenses.shop_id = excluded.shop_id
            AND expenses.sync_status != 'pending'
            AND NOT EXISTS (
              SELECT 1
              FROM sync_queue
              WHERE entity_type = 'expenses'
                AND entity_id = excluded.id
            );`,
          [
            expense.id,
            shop.id,
            expense.category_id,
            expense.title,
            expense.description,
            toPaisa(expense.amount),
            expense.expense_type,
            expense.expense_date,
            expense.payment_method,
            expense.reference_number,
            expense.created_at,
            expense.created_at,
          ],
        );

        downloaded++;
      }
    });

    page++;
  } while (page <= totalPages);

  return {
    success: true,
    downloaded,
    skipped,
    message: `${downloaded} expenses downloaded, ${skipped} pending local changes skipped.`,
  };
}
