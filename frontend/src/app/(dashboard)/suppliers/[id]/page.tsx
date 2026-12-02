"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Truck,
  Phone,
  Mail,
  MapPin,
  FileText,
  ShoppingBag,
  CalendarDays,
  RefreshCw,
  Pencil,
  Package,
} from "lucide-react";

// Replace this import with your actual API helper.
import { apiRequest } from "@/lib/api";

interface PurchaseHistory {
  id: string;
  purchase_number: string;
  purchase_date: string;
  total_amount: number;
  status: string;
}

interface Supplier {
  id: string;
  supplier_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  purchase_count: number;
  total_purchase_amount: number;
  last_purchase_date: string | null;
  purchase_history: PurchaseHistory[];
}

const money = (amount: number | string) =>
  `Rs. ${Number(amount || 0).toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const dateFormat = (date: string | null) => {
  if (!date) return "—";

  return new Date(date).toLocaleDateString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export default function SupplierDetailsPage() {
  const params = useParams();
  const supplierId = params.id as string;

  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchSupplier = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await apiRequest<{
        success: boolean;
        message: string;
        data: Supplier;
      }>(`/suppliers/${supplierId}`);

      if (!response.success) {
        throw new Error(response.message || "Failed to fetch supplier.");
      }

      setSupplier(response.data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while fetching supplier.",
      );
    } finally {
      setLoading(false);
    }
  }, [supplierId]);

  useEffect(() => {
    fetchSupplier();
  }, [fetchSupplier]);

  const inputClass =
    "rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground";

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-64 animate-pulse rounded-lg bg-muted" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="h-28 animate-pulse rounded-xl border border-border bg-card"
            />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    );
  }

  if (error || !supplier) {
    return (
      <div className="space-y-4">
        <Link
          href="/suppliers"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Suppliers
        </Link>

        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {error || "Supplier not found."}
        </div>

        <button
          onClick={fetchSupplier}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"
        >
          <RefreshCw className="h-4 w-4" />
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/suppliers"
            className="mb-3 inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Suppliers
          </Link>

          <div className="flex items-center gap-2">
            <Truck className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">
              {supplier.supplier_name}
            </h1>
          </div>

          <p className="mt-1 text-sm text-muted-foreground">
            Supplier details and purchase history.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={fetchSupplier}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>

          <Link
            href={`/suppliers/${supplier.id}/edit`}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90"
          >
            <Pencil className="h-4 w-4" />
            Edit Supplier
          </Link>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Total Purchases</p>
              <p className="mt-2 text-2xl font-bold text-foreground">
                {supplier.purchase_count}
              </p>
            </div>
            <div className="rounded-lg bg-primary/10 p-3">
              <ShoppingBag className="h-5 w-5 text-primary" />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                Total Purchase Amount
              </p>
              <p className="mt-2 text-2xl font-bold text-foreground">
                {money(supplier.total_purchase_amount)}
              </p>
            </div>
            <div className="rounded-lg bg-primary/10 p-3">
              <Package className="h-5 w-5 text-primary" />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Last Purchase</p>
              <p className="mt-2 text-xl font-bold text-foreground">
                {dateFormat(supplier.last_purchase_date)}
              </p>
            </div>
            <div className="rounded-lg bg-primary/10 p-3">
              <CalendarDays className="h-5 w-5 text-primary" />
            </div>
          </div>
        </div>
      </div>

      {/* Supplier Information */}
      <div className="rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-semibold text-foreground">
            Supplier Information
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Registered contact and business information.
          </p>
        </div>

        <div className="grid gap-6 p-5 sm:grid-cols-2">
          <div>
            <p className="text-xs text-muted-foreground">Supplier Name</p>
            <p className="mt-1 font-medium text-foreground">
              {supplier.supplier_name}
            </p>
          </div>

          <div>
            <p className="text-xs text-muted-foreground">Phone Number</p>
            <p className="mt-1 flex items-center gap-2 font-medium text-foreground">
              <Phone className="h-4 w-4 text-muted-foreground" />
              {supplier.phone || "Not provided"}
            </p>
          </div>

          <div>
            <p className="text-xs text-muted-foreground">Email Address</p>
            <p className="mt-1 flex items-center gap-2 font-medium text-foreground">
              <Mail className="h-4 w-4 text-muted-foreground" />
              {supplier.email || "Not provided"}
            </p>
          </div>

          <div>
            <p className="text-xs text-muted-foreground">Address</p>
            <p className="mt-1 flex items-center gap-2 font-medium text-foreground">
              <MapPin className="h-4 w-4 text-muted-foreground" />
              {supplier.address || "Not provided"}
            </p>
          </div>

          <div className="sm:col-span-2">
            <p className="text-xs text-muted-foreground">Notes</p>
            <p className="mt-1 flex items-start gap-2 text-sm text-foreground">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              {supplier.notes || "No notes available."}
            </p>
          </div>
        </div>
      </div>

      {/* Purchase History */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-semibold text-foreground">Purchase History</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Latest 10 purchases from this supplier.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-5 py-4 font-semibold">Purchase Number</th>
                <th className="px-5 py-4 font-semibold">Purchase Date</th>
                <th className="px-5 py-4 font-semibold">Amount</th>
                <th className="px-5 py-4 font-semibold">Status</th>
                <th className="px-5 py-4 text-right font-semibold">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-border">
              {supplier.purchase_history.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-14 text-center">
                    <ShoppingBag className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
                    <p className="font-semibold text-foreground">
                      No purchases found
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Purchases associated with this supplier will appear here.
                    </p>
                  </td>
                </tr>
              ) : (
                supplier.purchase_history.map((purchase) => (
                  <tr
                    key={purchase.id}
                    className="transition hover:bg-muted/50"
                  >
                    <td className="px-5 py-4 font-semibold text-foreground">
                      {purchase.purchase_number}
                    </td>

                    <td className="px-5 py-4 text-muted-foreground">
                      {dateFormat(purchase.purchase_date)}
                    </td>

                    <td className="px-5 py-4 font-semibold text-foreground">
                      {money(purchase.total_amount)}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                          purchase.status === "received"
                            ? "bg-green-500/10 text-green-600"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {purchase.status}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-right">
                      <Link
                        href={`/purchases/${purchase.id}`}
                        className="font-medium text-primary transition hover:underline"
                      >
                        View Purchase
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Information */}
      <div className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:justify-between">
        <p>Supplier created: {dateFormat(supplier.created_at)}</p>
        <p>Last updated: {dateFormat(supplier.updated_at)}</p>
      </div>
    </div>
  );
}
