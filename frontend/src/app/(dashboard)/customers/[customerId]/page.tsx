"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  CreditCard,
  Edit,
  FileText,
  Mail,
  MapPin,
  Phone,
  ShoppingBag,
  User,
} from "lucide-react";

import { apiRequest } from "@/lib/api";

interface Customer {
  id: string;
  customer_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
  total_purchases: number;
  total_spent: string;
  total_paid: string;
  outstanding_balance: string;
}

interface Purchase {
  sale_id: string;
  sale_number: string;
  sale_date: string;
  subtotal: string;
  discount: string;
  tax: string;
  total_amount: string;
  status: string;
  total_paid: string;
  outstanding_balance: string;
}

interface CustomerResponse {
  success: boolean;
  data: Customer;
}

interface PurchasesResponse {
  success: boolean;
  data: {
    customer: {
      id: string;
      customer_name: string;
    };
    purchases: Purchase[];
  };
  pagination: {
    total: number;
    page: number;
    limit: number;
    total_pages: number;
  };
}

type PaymentMethod = "cash" | "bank" | "easypaisa" | "jazzcash" | "other";

interface AddPaymentResponse {
  success: boolean;
  message: string;
  data: {
    payment: {
      id: string;
      amount: string;
      payment_method: PaymentMethod;
      payment_date: string;
      reference_number: string | null;
      notes: string | null;
    };
    total_amount: string;
    paid_amount: string;
    remaining_balance: string;
  };
}

const money = (value: string | number) =>
  `Rs. ${Number(value || 0).toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

const inputClass =
  "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/10";

const secondaryButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50";

export default function CustomerDetailsPage() {
  const params = useParams<{ customerId: string }>();
  const customerId = params.customerId;

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedSale, setSelectedSale] = useState<Purchase | null>(null);

  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");

  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentSuccess, setPaymentSuccess] = useState("");

  const handleReceivePayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedSale) return;

    const amount = Number(paymentAmount);
    const remaining = Number(selectedSale.outstanding_balance);

    if (!Number.isFinite(amount) || amount <= 0) {
      setPaymentError("Enter a valid payment amount.");
      return;
    }

    if (amount > remaining) {
      setPaymentError(
        `Payment cannot exceed Rs. ${remaining.toLocaleString("en-PK")}.`,
      );
      return;
    }

    try {
      setSavingPayment(true);
      setPaymentError("");
      setPaymentSuccess("");

      const response = await apiRequest<AddPaymentResponse>(
        `/sales/${selectedSale.sale_id}/payments`,
        {
          method: "POST",
          body: JSON.stringify({
            amount,
            payment_method: paymentMethod,
            reference_number: referenceNumber.trim() || null,
            notes: paymentNotes.trim() || null,
          }),
        },
      );

      const { paid_amount, remaining_balance } = response.data;

      // Update the selected bill in the purchase ledger.
      setPurchases((previous) =>
        previous.map((purchase) =>
          purchase.sale_id === selectedSale.sale_id
            ? {
                ...purchase,
                total_paid: paid_amount,
                outstanding_balance: remaining_balance,
              }
            : purchase,
        ),
      );

      // Update the customer's account summary.
      setCustomer((previous) =>
        previous
          ? {
              ...previous,
              total_paid: (Number(previous.total_paid) + amount).toFixed(2),
              outstanding_balance: (
                Number(previous.outstanding_balance) - amount
              ).toFixed(2),
            }
          : previous,
      );

      setPaymentSuccess(`Payment of ${money(amount)} received successfully.`);

      // Close and reset the form.
      setSelectedSale(null);
      setPaymentAmount("");
      setPaymentMethod("cash");
      setReferenceNumber("");
      setPaymentNotes("");
    } catch (err) {
      setPaymentError(
        err instanceof Error ? err.message : "Failed to record payment.",
      );
    } finally {
      setSavingPayment(false);
    }
  };

  useEffect(() => {
    const loadCustomerDetails = async () => {
      try {
        setLoading(true);
        setError("");

        // Fetch customer information and purchase history together.
        const [customerResponse, purchasesResponse] = await Promise.all([
          apiRequest<CustomerResponse>(`/customers/${customerId}`),
          apiRequest<PurchasesResponse>(
            `/customers/${customerId}/purchases?limit=100&page=1`,
          ),
        ]);

        setCustomer(customerResponse.data);
        setPurchases(purchasesResponse.data.purchases);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load customer details.",
        );
      } finally {
        setLoading(false);
      }
    };

    if (customerId) {
      loadCustomerDetails();
    }
  }, [customerId]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <div className="h-7 w-48 animate-pulse rounded-lg bg-muted" />
          <div className="h-4 w-64 animate-pulse rounded-lg bg-muted" />
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 animate-pulse rounded-full bg-muted" />
            <div className="flex-1 space-y-2">
              <div className="h-5 w-40 animate-pulse rounded bg-muted" />
              <div className="h-4 w-52 animate-pulse rounded bg-muted" />
            </div>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="h-12 animate-pulse rounded-lg bg-muted"
              />
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-28 animate-pulse rounded-xl border border-border bg-muted/50"
            />
          ))}
        </div>

        <div className="h-64 animate-pulse rounded-xl border border-border bg-muted/50" />
      </div>
    );
  }

  if (error || !customer) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          {error || "Customer not found."}
        </div>

        <Link
          href="/customers"
          className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
        >
          <ArrowLeft size={16} />
          Back to customers
        </Link>
      </div>
    );
  }

  const outstanding = Number(customer.outstanding_balance || 0);

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/customers"
            className="mb-3 inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft size={16} />
            Back to customers
          </Link>

          <h1 className="text-2xl font-bold text-foreground">
            Customer Details
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            View customer information and account history.
          </p>
        </div>

        <Link
          href={`/customers/${customer.id}/edit`}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90"
        >
          <Edit size={16} />
          Edit Customer
        </Link>
      </div>

      {/* Customer information */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-start gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <User size={26} />
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold text-foreground">
              {customer.customer_name}
            </h2>

            <p className="mt-1 text-sm text-muted-foreground">
              Customer since {formatDate(customer.created_at)}
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-5 border-t border-border pt-5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex items-start gap-3">
            <Phone size={18} className="mt-0.5 text-muted-foreground" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Phone</p>
              <p className="mt-1 break-words text-sm font-medium text-foreground">
                {customer.phone || "Not provided"}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Mail size={18} className="mt-0.5 text-muted-foreground" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Email</p>
              <p className="mt-1 break-words text-sm font-medium text-foreground">
                {customer.email || "Not provided"}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <MapPin size={18} className="mt-0.5 text-muted-foreground" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Address</p>
              <p className="mt-1 break-words text-sm font-medium text-foreground">
                {customer.address || "Not provided"}
              </p>
            </div>
          </div>
        </div>

        {customer.notes && (
          <div className="mt-5 rounded-lg border border-border bg-muted/40 p-4">
            <p className="text-xs font-medium text-muted-foreground">Notes</p>
            <p className="mt-1 text-sm text-foreground">{customer.notes}</p>
          </div>
        )}
      </div>

      {/* Financial summary */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Total Purchases"
          value={String(customer.total_purchases)}
          icon={<ShoppingBag size={20} />}
        />

        <SummaryCard
          title="Total Amount"
          value={money(customer.total_spent)}
          icon={<FileText size={20} />}
        />

        <SummaryCard
          title="Total Received"
          value={money(customer.total_paid)}
          icon={<CreditCard size={20} />}
        />

        <SummaryCard
          title="Outstanding Balance"
          value={money(customer.outstanding_balance)}
          icon={<CreditCard size={20} />}
          danger={outstanding > 0}
        />
      </div>

      {/* Payment success message */}
      {paymentSuccess && (
        <div className="rounded-lg border border-green-500/20 bg-green-500/10 p-4 text-sm text-green-700 dark:text-green-400">
          {paymentSuccess}
        </div>
      )}

      {/* Receive Payment Form */}
      {selectedSale && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                Receive Payment
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Recording payment for {selectedSale.sale_number}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedSale(null);
                setPaymentError("");
              }}
              className={secondaryButtonClass}
            >
              Cancel
            </button>
          </div>

          <div className="mb-5 rounded-lg border border-border bg-muted/40 p-4">
            <p className="text-sm text-muted-foreground">Remaining balance</p>
            <p className="mt-1 text-2xl font-bold text-destructive">
              {money(selectedSale.outstanding_balance)}
            </p>
          </div>

          <form onSubmit={handleReceivePayment} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium text-foreground">
                  Payment Amount *
                </label>
                <input
                  type="number"
                  min="0.01"
                  max={selectedSale.outstanding_balance}
                  step="0.01"
                  required
                  value={paymentAmount}
                  onChange={(event) => setPaymentAmount(event.target.value)}
                  placeholder="Enter amount"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-foreground">
                  Payment Method *
                </label>
                <select
                  value={paymentMethod}
                  onChange={(event) =>
                    setPaymentMethod(event.target.value as PaymentMethod)
                  }
                  className={inputClass}
                >
                  <option value="cash">Cash</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="easypaisa">Easypaisa</option>
                  <option value="jazzcash">JazzCash</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-2 block text-sm font-medium text-foreground">
                  Reference Number
                </label>
                <input
                  type="text"
                  value={referenceNumber}
                  onChange={(event) => setReferenceNumber(event.target.value)}
                  placeholder="Transaction ID (optional)"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-2 block text-sm font-medium text-foreground">
                  Notes
                </label>
                <textarea
                  value={paymentNotes}
                  onChange={(event) => setPaymentNotes(event.target.value)}
                  rows={3}
                  placeholder="Optional payment notes..."
                  className={inputClass}
                />
              </div>
            </div>

            {paymentError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                {paymentError}
              </div>
            )}

            <button
              type="submit"
              disabled={savingPayment}
              className="inline-flex w-full items-center justify-center rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {savingPayment ? "Recording Payment..." : "Record Payment"}
            </button>
          </form>
        </div>
      )}

      {/* Purchase ledger */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
          <div>
            <h2 className="font-semibold text-foreground">Purchase Ledger</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              All bills and their payment status.
            </p>
          </div>

          <span className="rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
            {purchases.length} bills loaded
          </span>
        </div>

        {purchases.length === 0 ? (
          <div className="p-10 text-center">
            <ShoppingBag
              size={32}
              className="mx-auto text-muted-foreground/50"
            />
            <p className="mt-3 font-medium text-foreground">No purchases yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Purchases made by this customer will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-5 py-4">Bill Number</th>
                  <th className="px-5 py-4">Date</th>
                  <th className="px-5 py-4">Total</th>
                  <th className="px-5 py-4">Paid</th>
                  <th className="px-5 py-4">Due</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-border">
                {purchases.map((purchase) => {
                  const due = Number(purchase.outstanding_balance);

                  return (
                    <tr
                      key={purchase.sale_id}
                      className="transition-colors hover:bg-muted/50"
                    >
                      <td className="whitespace-nowrap px-5 py-4 font-semibold text-foreground">
                        {purchase.sale_number}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-muted-foreground">
                        {formatDate(purchase.sale_date)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 font-medium text-foreground">
                        {money(purchase.total_amount)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 font-medium text-green-600 dark:text-green-400">
                        {money(purchase.total_paid)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 font-medium">
                        <span
                          className={
                            due > 0
                              ? "text-destructive"
                              : "text-green-600 dark:text-green-400"
                          }
                        >
                          {money(purchase.outstanding_balance)}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            due > 0
                              ? "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400"
                              : "bg-green-500/10 text-green-700 dark:text-green-400"
                          }`}
                        >
                          {due > 0 ? "Partially Paid" : "Paid"}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        <div className="flex items-center gap-3">
                          <Link
                            href={`/sales/${purchase.sale_id}`}
                            className="font-medium text-primary hover:underline"
                          >
                            View Bill
                          </Link>

                          {Number(purchase.outstanding_balance) > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSale(purchase);
                                setPaymentAmount("");
                                setPaymentMethod("cash");
                                setReferenceNumber("");
                                setPaymentNotes("");
                                setPaymentError("");
                                setPaymentSuccess("");
                              }}
                              className="rounded-lg bg-primary/10 px-3 py-2 text-xs font-semibold text-primary transition hover:bg-primary/20"
                            >
                              Receive Payment
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment history */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <CalendarDays size={19} className="text-muted-foreground" />
          <h2 className="font-semibold text-foreground">Payment History</h2>
        </div>

        <p className="mt-2 text-sm text-muted-foreground">
          Total payments received: {money(customer.total_paid)}. Individual
          payment dates, methods and amounts will appear here after we add the
          customer payment-history API.
        </p>
      </div>
    </div>
  );
}

function SummaryCard({
  title,
  value,
  icon,
  danger = false,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{title}</p>

        <span className={danger ? "text-destructive" : "text-muted-foreground"}>
          {icon}
        </span>
      </div>

      <p
        className={`mt-3 text-xl font-bold ${
          danger ? "text-destructive" : "text-foreground"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
