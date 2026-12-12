import { db, getShop } from "@/database/database";
import { createCloudExpense, deleteCloudExpense } from "@/services/auth";

import { type Expense } from "@/services/expense-local";

type PendingExpenseSync = {
  id: string;
  entity_id: string;
  operation: "upsert" | "delete";
};

function paisaToRupees(amountPaisa: number): number {
  return amountPaisa / 100;
}

export type ExpenseSyncResult = {
  success: boolean;
  synced: number;
  failed: number;
  errors: string[];
  message: string;
};

export async function syncExpenses(): Promise<ExpenseSyncResult> {
  const result: ExpenseSyncResult = {
    success: true,
    synced: 0,
    failed: 0,
    errors: [],
    message: "",
  };

  const shop = getShop();

  if (!shop) {
    throw new Error("Local shop not found.");
  }

  const pendingItems = db.getAllSync<PendingExpenseSync>(
    `SELECT
       id,
       entity_id,
       operation
     FROM sync_queue
     WHERE entity_type = 'expenses'
     ORDER BY created_at ASC;`,
  );

  for (const item of pendingItems) {
    try {
      // ---------------------------------
      // DELETE CLOUD EXPENSE
      // ---------------------------------

      if (item.operation === "delete") {
        await deleteCloudExpense(item.entity_id);

        db.runSync(
          `DELETE FROM sync_queue
           WHERE entity_type = 'expenses'
             AND entity_id = ?
             AND operation = 'delete';`,
          [item.entity_id],
        );

        result.synced++;
        continue;
      }

      // ---------------------------------
      // GET LOCAL EXPENSE
      // ---------------------------------

      const expense = db.getFirstSync<Expense>(
        `SELECT *
         FROM expenses
         WHERE id = ?
           AND shop_id = ?;`,
        [item.entity_id, shop.id],
      );

      if (!expense) {
        // The local expense may have been deleted
        // before it was ever synchronized.
        db.runSync(
          `DELETE FROM sync_queue
           WHERE entity_type = 'expenses'
             AND entity_id = ?;`,
          [item.entity_id],
        );

        continue;
      }

      // ---------------------------------
      // UPLOAD EXPENSE
      // ---------------------------------

      await createCloudExpense({
        id: expense.id,
        category_id: expense.category_id,
        title: expense.title,
        description: expense.description,
        amount: paisaToRupees(expense.amount_paisa),
        expense_type: expense.expense_type,
        expense_date: expense.expense_date,
        payment_method:
          expense.payment_method === "bank_transfer"
            ? "bank"
            : expense.payment_method,
        reference_number: expense.reference_number,
      });

      // ---------------------------------
      // CHECK WHETHER LOCAL DATA CHANGED
      // ---------------------------------

      const currentExpense = db.getFirstSync<Expense>(
        `SELECT *
         FROM expenses
         WHERE id = ?
           AND shop_id = ?;`,
        [item.entity_id, shop.id],
      );

      if (
        currentExpense &&
        currentExpense.category_id === expense.category_id &&
        currentExpense.title === expense.title &&
        currentExpense.description === expense.description &&
        currentExpense.amount_paisa === expense.amount_paisa &&
        currentExpense.expense_type === expense.expense_type &&
        currentExpense.expense_date === expense.expense_date &&
        currentExpense.payment_method === expense.payment_method &&
        currentExpense.reference_number === expense.reference_number
      ) {
        db.withTransactionSync(() => {
          db.runSync(
            `UPDATE expenses
             SET sync_status = 'synced'
             WHERE id = ?
               AND shop_id = ?;`,
            [item.entity_id, shop.id],
          );

          db.runSync(
            `DELETE FROM sync_queue
             WHERE entity_type = 'expenses'
               AND entity_id = ?
               AND operation = 'upsert';`,
            [item.entity_id],
          );
        });

        result.synced++;
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Expense synchronization failed.";

      db.runSync(
        `UPDATE sync_queue
         SET attempts = attempts + 1,
             last_error = ?
         WHERE entity_type = 'expenses'
           AND entity_id = ?;`,
        [message, item.entity_id],
      );

      result.failed++;
      result.errors.push(`${item.entity_id}: ${message}`);

      console.error(`Expense sync failed (${item.entity_id}):`, message);
    }
  }

  result.success = result.failed === 0;

  result.message =
    result.failed === 0
      ? `${result.synced} expenses synchronized successfully.`
      : `${result.synced} expenses synchronized, ${result.failed} failed.`;

  return result;
}
