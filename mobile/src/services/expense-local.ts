import * as Crypto from "expo-crypto";

import { db, getShop } from "@/database/database";

// ---------------------------------------------
// TYPES
// ---------------------------------------------

export type ExpenseType = "business" | "personal";

export type ExpensePaymentMethod =
  | "cash"
  | "bank_transfer"
  | "easypaisa"
  | "jazzcash"
  | "other";

export type Expense = {
  id: string;
  shop_id: number;
  category_id: string | null;
  category_name: string | null;
  title: string;
  description: string | null;
  amount_paisa: number;
  expense_type: ExpenseType;
  expense_date: string;
  payment_method: string;
  reference_number: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  sync_status: string;
};

export type ExpenseCategory = {
  id: string;
  shop_id: number;
  category_name: string;
  expense_type: ExpenseType;
  created_at: string;
  updated_at: string;
  sync_status: string;
};

export type CreateExpenseInput = {
  category_id?: string | null;
  title: string;
  description?: string | null;
  amount_paisa: number;
  expense_type: ExpenseType;
  expense_date: string;
  payment_method: ExpensePaymentMethod;
  reference_number?: string | null;
  created_by?: string | null;
};

export type UpdateExpenseInput = CreateExpenseInput;

// ---------------------------------------------
// HELPERS
// ---------------------------------------------

function getActiveShopId(): number {
  const shop = getShop();

  if (!shop) {
    throw new Error("No shop is registered on this device.");
  }

  return shop.id;
}

function addToSyncQueue(
  entityId: string,
  operation: "upsert" | "delete" = "upsert",
) {
  db.runSync(
    `INSERT INTO sync_queue (
      id,
      entity_type,
      entity_id,
      operation
    )
    VALUES (?, 'expenses', ?, ?)
    ON CONFLICT(entity_type, entity_id)
    DO UPDATE SET
      operation = excluded.operation,
      created_at = CURRENT_TIMESTAMP,
      attempts = 0,
      last_error = NULL;`,
    [Crypto.randomUUID(), entityId, operation],
  );
}

function validateExpense(input: CreateExpenseInput) {
  if (!input.title.trim()) {
    throw new Error("Expense title is required.");
  }

  if (!Number.isSafeInteger(input.amount_paisa) || input.amount_paisa <= 0) {
    throw new Error("Expense amount must be greater than zero.");
  }

  if (!input.expense_date.trim()) {
    throw new Error("Expense date is required.");
  }

  if (!input.payment_method.trim()) {
    throw new Error("Payment method is required.");
  }
}

function validateCategory(
  categoryId: string | null | undefined,
  shopId: number,
  expenseType: ExpenseType,
) {
  if (!categoryId) return;

  const category = db.getFirstSync<ExpenseCategory>(
    `SELECT *
     FROM expense_categories
     WHERE id = ? AND shop_id = ?;`,
    [categoryId, shopId],
  );

  if (!category) {
    throw new Error("Selected expense category was not found.");
  }

  if (category.expense_type !== expenseType) {
    throw new Error("Category type does not match expense type.");
  }
}

// ---------------------------------------------
// GET EXPENSE CATEGORIES
// ---------------------------------------------

export function getExpenseCategories(
  expenseType?: ExpenseType,
): ExpenseCategory[] {
  const shopId = getActiveShopId();

  if (expenseType) {
    return db.getAllSync<ExpenseCategory>(
      `SELECT *
       FROM expense_categories
       WHERE shop_id = ? AND expense_type = ?
       ORDER BY category_name COLLATE NOCASE ASC;`,
      [shopId, expenseType],
    );
  }

  return db.getAllSync<ExpenseCategory>(
    `SELECT *
     FROM expense_categories
     WHERE shop_id = ?
     ORDER BY expense_type, category_name COLLATE NOCASE ASC;`,
    [shopId],
  );
}

// ---------------------------------------------
// GET EXPENSE HISTORY
// ---------------------------------------------

export function getExpenses(): Expense[] {
  const shopId = getActiveShopId();

  return db.getAllSync<Expense>(
    `SELECT
       e.*,
       c.category_name
     FROM expenses e
     LEFT JOIN expense_categories c
       ON c.id = e.category_id
     WHERE e.shop_id = ?
     ORDER BY e.expense_date DESC, e.created_at DESC;`,
    [shopId],
  );
}

// ---------------------------------------------
// GET ONE EXPENSE
// ---------------------------------------------

export function getExpenseById(expenseId: string): Expense | null {
  const shopId = getActiveShopId();

  return db.getFirstSync<Expense>(
    `SELECT
       e.*,
       c.category_name
     FROM expenses e
     LEFT JOIN expense_categories c
       ON c.id = e.category_id
     WHERE e.id = ? AND e.shop_id = ?
     LIMIT 1;`,
    [expenseId, shopId],
  );
}

// ---------------------------------------------
// ADD EXPENSE
// ---------------------------------------------

export function addExpense(input: CreateExpenseInput): string {
  validateExpense(input);

  const shopId = getActiveShopId();
  const expenseId = Crypto.randomUUID();

  validateCategory(input.category_id, shopId, input.expense_type);

  db.withTransactionSync(() => {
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
        created_by,
        sync_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending');`,
      [
        expenseId,
        shopId,
        input.category_id ?? null,
        input.title.trim(),
        input.description?.trim() || null,
        input.amount_paisa,
        input.expense_type,
        input.expense_date,
        input.payment_method,
        input.reference_number?.trim() || null,
        input.created_by ?? null,
      ],
    );

    addToSyncQueue(expenseId, "upsert");
  });

  return expenseId;
}

// ---------------------------------------------
// UPDATE EXPENSE
// ---------------------------------------------

export function updateExpense(
  expenseId: string,
  input: UpdateExpenseInput,
): void {
  validateExpense(input);

  const shopId = getActiveShopId();

  validateCategory(input.category_id, shopId, input.expense_type);

  db.withTransactionSync(() => {
    const existing = db.getFirstSync<{ id: string }>(
      `SELECT id
       FROM expenses
       WHERE id = ? AND shop_id = ?;`,
      [expenseId, shopId],
    );

    if (!existing) {
      throw new Error("Expense not found.");
    }

    db.runSync(
      `UPDATE expenses
       SET category_id = ?,
           title = ?,
           description = ?,
           amount_paisa = ?,
           expense_type = ?,
           expense_date = ?,
           payment_method = ?,
           reference_number = ?,
           created_by = ?,
           updated_at = CURRENT_TIMESTAMP,
           sync_status = 'pending'
       WHERE id = ? AND shop_id = ?;`,
      [
        input.category_id ?? null,
        input.title.trim(),
        input.description?.trim() || null,
        input.amount_paisa,
        input.expense_type,
        input.expense_date,
        input.payment_method,
        input.reference_number?.trim() || null,
        input.created_by ?? null,
        expenseId,
        shopId,
      ],
    );

    addToSyncQueue(expenseId, "upsert");
  });
}

// ---------------------------------------------
// DELETE EXPENSE
// ---------------------------------------------

export function deleteExpense(expenseId: string): void {
  const shopId = getActiveShopId();

  db.withTransactionSync(() => {
    const existing = db.getFirstSync<{ sync_status: string }>(
      `SELECT sync_status
       FROM expenses
       WHERE id = ? AND shop_id = ?;`,
      [expenseId, shopId],
    );

    if (!existing) {
      throw new Error("Expense not found.");
    }

    if (existing.sync_status === "pending") {
      // This expense has not been synced yet.
      // Remove its pending upload request as well.
      db.runSync(
        `DELETE FROM sync_queue
         WHERE entity_type = 'expenses'
           AND entity_id = ?;`,
        [expenseId],
      );
    } else {
      // A synced expense must also be deleted from the cloud.
      addToSyncQueue(expenseId, "delete");
    }

    db.runSync(
      `DELETE FROM expenses
       WHERE id = ? AND shop_id = ?;`,
      [expenseId, shopId],
    );
  });
}

// ---------------------------------------------
// EXPENSE TOTALS
// ---------------------------------------------

export type ExpenseSummary = {
  todayPaisa: number;
  monthPaisa: number;
  businessPaisa: number;
  personalPaisa: number;
};

export function getExpenseSummary(): ExpenseSummary {
  const shopId = getActiveShopId();

  const today = new Date();
  const todayString = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  const monthString = todayString.slice(0, 7);

  const result = db.getFirstSync<ExpenseSummary>(
    `SELECT
       COALESCE(
         SUM(
           CASE
             WHEN substr(expense_date, 1, 10) = ?
             THEN amount_paisa
             ELSE 0
           END
         ), 0
       ) AS todayPaisa,

       COALESCE(
         SUM(
           CASE
             WHEN substr(expense_date, 1, 7) = ?
             THEN amount_paisa
             ELSE 0
           END
         ), 0
       ) AS monthPaisa,

       COALESCE(
         SUM(
           CASE
             WHEN expense_type = 'business'
               AND substr(expense_date, 1, 7) = ?
             THEN amount_paisa
             ELSE 0
           END
         ), 0
       ) AS businessPaisa,

       COALESCE(
         SUM(
           CASE
             WHEN expense_type = 'personal'
               AND substr(expense_date, 1, 7) = ?
             THEN amount_paisa
             ELSE 0
           END
         ), 0
       ) AS personalPaisa

     FROM expenses
     WHERE shop_id = ?;`,
    [todayString, monthString, monthString, monthString, shopId],
  );

  return (
    result ?? {
      todayPaisa: 0,
      monthPaisa: 0,
      businessPaisa: 0,
      personalPaisa: 0,
    }
  );
}
