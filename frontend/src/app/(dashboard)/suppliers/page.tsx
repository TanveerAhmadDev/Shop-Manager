"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  Truck,
  Eye,
  Pencil,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Users,
  ShoppingBag,
  Wallet,
  Mail,
  Phone,
} from "lucide-react";

import { apiRequest } from "@/lib/api";

interface Supplier {
  id: string;
  supplier_name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  total_purchases: number;
  total_purchase_amount: number | string;
  last_purchase_date: string | null;
}

interface SuppliersResponse {
  success: boolean;
  message: string;
  data: Supplier[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const money = (value: number | string) =>
  `Rs. ${Number(value || 0).toLocaleString("en-PK")}`;

const inputClass =
  "w-full rounded-lg border border-border bg-background py-2.5 pl-10 pr-4 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/10";

const secondaryButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50";

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchSuppliers = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        page: String(page),
        limit: "10",
      });

      if (search.trim()) {
        params.set("search", search.trim());
      }

      const response = await apiRequest<SuppliersResponse>(
        `/suppliers?${params.toString()}`,
      );

      setSuppliers(response.data);

      console.log(suppliers);

      setTotalPages(response.pagination.totalPages);
      setTotal(response.pagination.total);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load suppliers.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    fetchSuppliers();
  }, [fetchSuppliers]);

  // Reset to first page when searching.
  const handleSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Truck className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Suppliers</h1>
          </div>

          <p className="mt-1 text-sm text-muted-foreground">
            Manage your furniture suppliers and their purchase records.
          </p>
        </div>

        <Link
          href="/suppliers/new"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          Add Supplier
        </Link>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Total Suppliers</p>
              <p className="mt-2 text-2xl font-bold text-foreground">{total}</p>
            </div>

            <div className="rounded-lg bg-primary/10 p-3">
              <Users className="h-5 w-5 text-primary" />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                Purchases on Current Page
              </p>
              <p className="mt-2 text-2xl font-bold text-foreground">
                {suppliers.reduce(
                  (sum, supplier) =>
                    sum + Number(supplier.total_purchases || 0),
                  0,
                )}
              </p>
            </div>

            <div className="rounded-lg bg-primary/10 p-3">
              <ShoppingBag className="h-5 w-5 text-primary" />
            </div>
          </div>
        </div>
      </div>

      {/* Search and Refresh */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

          <input
            type="text"
            value={search}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="Search by supplier name, phone or email..."
            className={inputClass}
          />
        </div>

        <button
          onClick={fetchSuppliers}
          disabled={loading}
          className={secondaryButtonClass}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Error Message */}
      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Suppliers Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-semibold text-foreground">Supplier Records</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            View and manage your registered suppliers.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-5 py-4 font-semibold">Supplier</th>
                <th className="px-5 py-4 font-semibold">Contact</th>
                <th className="px-5 py-4 font-semibold">Purchases</th>
                <th className="px-5 py-4 font-semibold">Total Amount</th>
                <th className="px-5 py-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-border">
              {loading ? (
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={index}>
                    <td colSpan={5} className="px-5 py-5">
                      <div className="h-10 animate-pulse rounded-lg bg-muted" />
                    </td>
                  </tr>
                ))
              ) : suppliers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-14 text-center">
                    <Truck className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />

                    <p className="font-semibold text-foreground">
                      No suppliers found
                    </p>

                    <p className="mt-1 text-xs text-muted-foreground">
                      {search
                        ? "Try searching with a different name or phone number."
                        : "Add your first supplier to start recording purchases."}
                    </p>

                    {!search && (
                      <Link
                        href="/suppliers/new"
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
                      >
                        <Plus className="h-4 w-4" />
                        Add Supplier
                      </Link>
                    )}
                  </td>
                </tr>
              ) : (
                suppliers.map((supplier) => (
                  <tr
                    key={supplier.id}
                    className="transition hover:bg-muted/50"
                  >
                    {/* Supplier Information */}
                    <td className="px-5 py-4">
                      <p className="font-semibold text-foreground">
                        {supplier.supplier_name}
                      </p>

                      <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Mail className="h-3 w-3" />
                        {supplier.email || "No email"}
                      </div>
                    </td>

                    {/* Contact Information */}
                    <td className="px-5 py-4">
                      <p className="font-medium text-foreground">
                        {supplier.contact_person || "—"}
                      </p>

                      <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Phone className="h-3 w-3" />
                        {supplier.phone || "No phone"}
                      </div>
                    </td>

                    {/* Total Purchases */}
                    <td className="px-5 py-4">
                      <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                        {supplier.total_purchases ?? 0} purchases
                      </span>
                    </td>

                    {/* Total Amount */}
                    <td className="px-5 py-4">
                      <p className="font-semibold text-foreground">
                        {money(supplier.total_purchase_amount)}
                      </p>
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <Link
                          href={`/suppliers/${supplier.id}`}
                          title="View supplier"
                          aria-label={`View ${supplier.supplier_name}`}
                          className="rounded-lg border border-border bg-background p-2 text-muted-foreground transition hover:border-primary hover:bg-primary/5 hover:text-primary"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>

                        <Link
                          href={`/suppliers/${supplier.id}/edit`}
                          title="Edit supplier"
                          aria-label={`Edit ${supplier.supplier_name}`}
                          className="rounded-lg border border-border bg-background p-2 text-muted-foreground transition hover:border-primary hover:bg-primary/5 hover:text-primary"
                        >
                          <Pencil className="h-4 w-4" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && suppliers.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">
              Page {page} of {Math.max(totalPages, 1)} · {total} suppliers
            </p>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                disabled={page <= 1}
                aria-label="Previous page"
                className="rounded-lg border border-border p-2 text-muted-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                onClick={() =>
                  setPage((prev) => Math.min(totalPages, prev + 1))
                }
                disabled={page >= totalPages}
                aria-label="Next page"
                className="rounded-lg border border-border p-2 text-muted-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
