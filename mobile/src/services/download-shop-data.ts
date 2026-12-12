import { downloadCategories } from "@/services/category-download";
import { downloadExpenseCategories } from "@/services/expense-category-download";
import { downloadProducts } from "@/services/product-download";
import { downloadSuppliers } from "@/services/supplier-download";
import { downloadPurchases } from "@/services/purchase/purchase-download";
import { downloadInventoryAdjustments } from "@/services/inventory-adjustment-download";
import { downloadCustomers } from "@/services/customer-download";
import { downloadSales } from "./sales-download";
import { downloadExpenses } from "@/services/expense-download";
import type { AuthUser } from "@/services/auth";
import { downloadWarrantyPolicies } from "./warranty-policy-download";

export async function downloadShopData(role: AuthUser["role"]) {
  try {
    // 1. Download categories first.
    const categories = await downloadCategories();

    // 2. Download expense categories.
    const expenseCategories = await downloadExpenseCategories();

    // 3. Download products.
    const products = await downloadProducts();

    // 4. Download suppliers before purchases.
    const suppliers = await downloadSuppliers();

    // 5. Download purchases and inventory.
    const purchases = await downloadPurchases();

    // 6. Download inventory adjustments.
    const adjustments = await downloadInventoryAdjustments();

    // 7. Download customers before sales.
    const customers = await downloadCustomers();

    // 8. Download sales.
    const sales = await downloadSales();

    const policies = await downloadWarrantyPolicies();

    // 9. Expenses are accessible only to owners.
    let expenses = null;

    if (role === "owner") {
      expenses = await downloadExpenses();
    }

    return {
      success: true,
      categories,
      expenseCategories,
      products,
      suppliers,
      purchases,
      adjustments,
      customers,
      sales,
      policies,
      expenses,
      message: "Shop data downloaded successfully.",
    };
  } catch (error) {
    console.error("Shop data download failed:", error);
    throw error;
  }
}
