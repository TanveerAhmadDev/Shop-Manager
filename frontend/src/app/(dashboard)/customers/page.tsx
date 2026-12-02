"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  Users,
  Eye,
  Pencil,
  RefreshCw,
  Phone,
  Mail,
} from "lucide-react";

import { apiRequest } from "@/lib/api";

interface Customer {
  id: string;
  customer_name: string;
  customer_phone: string | null;
  email: string | null;
  address: string | null;
  total_purchases: number | string;
  total_spent: number | string;
  total_paid: number | string;
  outstanding_balance: number | string;
}

interface CustomersResponse {
  success: boolean;
  message: string;
  data: Customer[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

const money = (value: number | string) =>
  `Rs. ${Number(value || 0).toLocaleString("en-PK")}`;

const inputClass =
  "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/10";

const secondaryButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50";

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Fetch customers
  const fetchCustomers = useCallback(async () => {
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

      const response = await apiRequest<CustomersResponse>(
        `/customers?${params.toString()}`,
      );

      setCustomers(response.data);
      setTotal(response.pagination.total);
      setTotalPages(response.pagination.total_pages);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load customers.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  // Load customers when page or search changes
  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  // Search handler
  const handleSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Heading */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Customers</h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Manage your customers, purchases, and outstanding balances.
          </p>
        </div>

        <Link
          href="/customers/new"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90"
        >
          <Plus size={17} />
          Add Customer
        </Link>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:flex-wrap">
        <div className="relative min-w-0 flex-1">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />

          <input
            type="text"
            value={search}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="Search customer name, phone or email..."
            className={`${inputClass} pl-10`}
          />
        </div>

        <button
          type="button"
          onClick={() => fetchCustomers()}
          disabled={loading}
          className={secondaryButtonClass}
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <span>{error}</span>

          <button
            type="button"
            onClick={() => fetchCustomers()}
            className="font-semibold underline underline-offset-4"
          >
            Retry
          </button>
        </div>
      )}

      {/* Customers Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {/* Table Heading */}
        <div className="flex items-center justify-between gap-3 border-b border-border p-5">
          <div className="flex items-center gap-2">
            <Users size={19} className="text-muted-foreground" />

            <h2 className="font-semibold text-foreground">
              Customer Directory
            </h2>
          </div>

          <span className="text-xs text-muted-foreground">
            {total} customers
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-5 py-4">Customer</th>
                <th className="px-5 py-4">Contact</th>
                <th className="px-5 py-4">Purchases</th>
                <th className="px-5 py-4">Total Spent</th>
                <th className="px-5 py-4">Balance Due</th>
                <th className="px-5 py-4 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-12 text-center text-muted-foreground"
                  >
                    Loading customers...
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-16 text-center">
                    <Users
                      size={32}
                      className="mx-auto mb-3 text-muted-foreground/50"
                    />

                    <p className="font-medium text-foreground">
                      No customers found
                    </p>

                    <p className="mt-1 text-xs text-muted-foreground">
                      Add your first customer to start managing customer
                      records.
                    </p>

                    <Link
                      href="/customers/new"
                      className="mt-4 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
                    >
                      <Plus size={16} />
                      Add Customer
                    </Link>
                  </td>
                </tr>
              ) : (
                customers.map((customer) => (
                  <tr
                    key={customer.id}
                    className="transition-colors hover:bg-muted/50"
                  >
                    {/* Customer */}
                    <td className="px-5 py-4">
                      <p className="font-semibold text-foreground">
                        {customer.customer_name}
                      </p>
                    </td>

                    {/* Contact */}
                    <td className="px-5 py-4">
                      {customer.customer_phone ? (
                        <div className="flex items-center gap-2 text-foreground">
                          <Phone size={14} className="text-muted-foreground" />
                          {customer.customer_phone}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">No phone</span>
                      )}

                      {customer.email && (
                        <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                          <Mail size={12} />
                          {customer.email}
                        </div>
                      )}
                    </td>

                    {/* Purchases */}
                    <td className="px-5 py-4 text-muted-foreground">
                      {customer.total_purchases ?? 0}
                    </td>

                    {/* Total Spent */}
                    <td className="px-5 py-4 font-medium text-foreground">
                      {money(customer.total_spent)}
                    </td>

                    {/* Balance Due */}
                    <td className="px-5 py-4">
                      <span
                        className={
                          Number(customer.outstanding_balance) > 0
                            ? "font-semibold text-destructive"
                            : "font-medium text-green-600 dark:text-green-400"
                        }
                      >
                        {money(customer.outstanding_balance)}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <Link
                          href={`/customers/${customer.id}`}
                          title="View customer"
                          className="rounded-lg border border-border bg-background p-2 text-muted-foreground transition hover:bg-accent hover:text-foreground"
                        >
                          <Eye size={16} />
                        </Link>

                        <Link
                          href={`/customers/${customer.id}/edit`}
                          title="Edit customer"
                          className="rounded-lg border border-border bg-background p-2 text-muted-foreground transition hover:bg-accent hover:text-foreground"
                        >
                          <Pencil size={16} />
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
        {!loading && customers.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4">
            <p className="text-xs text-muted-foreground">
              Page {page} of {Math.max(totalPages, 1)} · {total} customers
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((previous) => Math.max(1, previous - 1))}
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>

              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() =>
                  setPage((previous) => Math.min(totalPages, previous + 1))
                }
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
