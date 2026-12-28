"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";

import {
  CreditCard,
  CalendarDays,
  Clock,
  Smartphone,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  Receipt,
  Send,
  Copy,
  Check,
} from "lucide-react";

import { apiRequest } from "@/lib/api";
import { toast } from "@/components/ui/toast";

interface Payment {
  id: string;
  amount: number;
  status: "pending" | "confirmed" | "rejected";
  period_start: string;
  period_end: string;
  payment_date: string;
  payment_method: string;
  transaction_reference: string;
}

// Temporary payment account details.
// Update these values whenever your final account details are ready.
const PAYMENT_ACCOUNT_TITLE = "Tanveer";
const JAZZCASH_NUMBER = "XXXXXXX";
const EASYPAISA_NUMBER = "XXXXXXX";

interface Subscription {
  subscription_id: string;
  shop_id: string;
  status: "trialing" | "active" | "expired" | "suspended" | "cancelled";
  trial_starts_at: string;
  trial_ends_at: string;
  current_period_start: string | null;
  current_period_end: string | null;
  plan_name: string;
  monthly_price: string;
  duration_days: number;
  trial_days: number;
  device_limit: number;
  payments: Payment[];
}

interface SubscriptionResponse {
  success: boolean;
  message: string;
  data: Subscription;
}

function formatDate(date: string | null) {
  if (!date) return "Not available";

  return new Date(date).toLocaleDateString("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatAmount(amount: number | string) {
  return Number(amount).toLocaleString("en-PK");
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    active: "bg-green-500/10 text-green-600",
    trialing: "bg-blue-500/10 text-blue-600",
    pending: "bg-amber-500/10 text-amber-600",
    confirmed: "bg-green-500/10 text-green-600",
    rejected: "bg-red-500/10 text-red-600",
    expired: "bg-red-500/10 text-red-600",
    suspended: "bg-red-500/10 text-red-600",
    cancelled: "bg-muted text-muted-foreground",
  };

  const icons: Record<string, ReactNode> = {
    active: <CheckCircle2 size={14} />,
    trialing: <Clock size={14} />,
    pending: <Clock size={14} />,
    confirmed: <CheckCircle2 size={14} />,
    rejected: <XCircle size={14} />,
    expired: <AlertCircle size={14} />,
    suspended: <AlertCircle size={14} />,
    cancelled: <XCircle size={14} />,
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold capitalize ${
        styles[status] || "bg-muted text-muted-foreground"
      }`}
    >
      {icons[status]}
      {status}
    </span>
  );
}

export default function SubscriptionPage() {
  const [paymentMethod, setPaymentMethod] = useState<
    "jazzcash" | "easypaisa" | "bank_transfer"
  >("jazzcash");

  const [transactionReference, setTransactionReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [copiedMethod, setCopiedMethod] = useState<
    "jazzcash" | "easypaisa" | ""
  >("");

  async function handleCopyNumber(
    method: "jazzcash" | "easypaisa",
    number: string,
  ) {
    try {
      await navigator.clipboard.writeText(number);

      setCopiedMethod(method);

      window.setTimeout(() => {
        setCopiedMethod("");
      }, 2000);
    } catch {
      toast.add({ title: "Unable to copy number." });
    }
  }

  async function handlePaymentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!transactionReference.trim()) {
      setPaymentError("Please enter your transaction reference.");
      return;
    }

    setSubmitting(true);
    setPaymentError("");
    setPaymentMessage("");

    try {
      const result = await apiRequest<{
        success: boolean;
        message: string;
        data: Payment;
      }>("/subscriptions/payments", {
        method: "POST",
        body: JSON.stringify({
          payment_method: paymentMethod,
          transaction_reference: transactionReference.trim(),
        }),
      });

      if (!result.success) {
        throw new Error(result.message || "Payment submission failed.");
      }

      setTransactionReference("");
      setPaymentMessage(
        "Payment submitted successfully. Waiting for admin verification.",
      );

      await fetchSubscription();
    } catch (error) {
      setPaymentError(
        error instanceof Error ? error.message : "Unable to submit payment.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const fetchSubscription = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await apiRequest<{
        success: boolean;
        message: string;
        data: {
          subscription: Subscription;
        };
      }>("/subscriptions/me");

      if (!result.success) {
        throw new Error(result.message || "Could not fetch subscription.");
      }

      const { subscription: saved } = result.data;
      const endDate = new Date(saved.current_period_end ?? saved.trial_ends_at);

      // The server keeps the status "trialing" or "active" after the end date.
      const hasEnded =
        ["trialing", "active"].includes(saved.status) && endDate < new Date();

      setSubscription({
        ...saved,
        status: hasEnded ? "expired" : saved.status,
        payments: saved.payments ?? [],
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while fetching subscription.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSubscription();
  }, [fetchSubscription]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="animate-spin text-primary" size={32} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-6">
        <p className="font-semibold text-destructive">{error}</p>

        <button
          onClick={fetchSubscription}
          className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          Try Again
        </button>
      </div>
    );
  }

  if (!subscription) {
    return <p>Subscription information is unavailable.</p>;
  }

  const statusLabel = {
    active: "Your subscription is active",
    trialing: "You are currently on your free trial",
    expired: "Your subscription has expired",
    suspended: "Your subscription is suspended",
    cancelled: "Your subscription is cancelled",
  }[subscription.status];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Subscription</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your Shop-Manage plan and payments.
          </p>
        </div>

        <button
          onClick={fetchSubscription}
          className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium transition hover:bg-accent"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {/* Subscription Status */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">
              Current subscription status
            </p>

            <div className="mt-3">
              <StatusBadge status={subscription.status} />
            </div>

            <h2 className="mt-4 text-xl font-bold">{statusLabel}</h2>

            {subscription.status === "expired" && (
              <p className="mt-2 text-sm text-muted-foreground">
                Renew it to use sales, purchases and expenses again. Your data
                is kept.
              </p>
            )}
          </div>

          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <CreditCard size={25} />
          </div>
        </div>
      </div>

      {/* Plan Details */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 text-muted-foreground">
            <CreditCard size={18} />
            <span className="text-sm font-medium">Current Plan</span>
          </div>

          <h3 className="mt-4 text-lg font-bold">{subscription.plan_name}</h3>

          <p className="mt-1 text-sm text-muted-foreground">
            Rs. {formatAmount(subscription.monthly_price)} / month
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Smartphone size={18} />
            <span className="text-sm font-medium">Device Limit</span>
          </div>

          <h3 className="mt-4 text-lg font-bold">
            {subscription.device_limit} Device
          </h3>

          <p className="mt-1 text-sm text-muted-foreground">
            Allowed devices for your shop
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 text-muted-foreground">
            <CalendarDays size={18} />
            <span className="text-sm font-medium">Plan Duration</span>
          </div>

          <h3 className="mt-4 text-lg font-bold">
            {subscription.duration_days} Days
          </h3>

          <p className="mt-1 text-sm text-muted-foreground">
            {subscription.trial_days}-day free trial
          </p>
        </div>
      </div>

      {/* Important Dates */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-bold">Subscription Dates</h2>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div>
            <p className="text-sm text-muted-foreground">Trial Started</p>
            <p className="mt-1 font-semibold">
              {formatDate(subscription.trial_starts_at)}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted-foreground">Trial Ends</p>
            <p className="mt-1 font-semibold">
              {formatDate(subscription.trial_ends_at)}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted-foreground">
              Current Billing Period Starts
            </p>
            <p className="mt-1 font-semibold">
              {formatDate(subscription.current_period_start)}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted-foreground">
              Current Billing Period Ends
            </p>
            <p className="mt-1 font-semibold">
              {formatDate(subscription.current_period_end)}
            </p>
          </div>
        </div>
      </div>

      {/* Payment History */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex items-center gap-2 border-b border-border p-5">
          <Receipt size={20} className="text-primary" />
          <h2 className="text-lg font-bold">Payment History</h2>
        </div>

        {subscription.payments.length === 0 ? (
          <div className="p-10 text-center">
            <Receipt size={35} className="mx-auto text-muted-foreground/50" />
            <p className="mt-3 font-medium">No payments yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Your payment records will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 font-semibold">Date</th>
                  <th className="px-5 py-3 font-semibold">Method</th>
                  <th className="px-5 py-3 font-semibold">
                    Transaction Reference
                  </th>
                  <th className="px-5 py-3 font-semibold">Amount</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-border">
                {subscription.payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="px-5 py-4 whitespace-nowrap">
                      {formatDate(payment.payment_date)}
                    </td>

                    <td className="px-5 py-4 capitalize">
                      {payment.payment_method.replace("_", " ")}
                    </td>

                    <td className="px-5 py-4 font-medium">
                      {payment.transaction_reference}
                    </td>

                    <td className="px-5 py-4 whitespace-nowrap font-semibold">
                      Rs. {formatAmount(payment.amount)}
                    </td>

                    <td className="px-5 py-4">
                      <StatusBadge status={payment.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Submit Payment */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-2">
          <CreditCard size={20} className="text-primary" />
          <h2 className="text-lg font-bold">Renew Subscription</h2>
        </div>

        <p className="mt-1 text-sm text-muted-foreground">
          Submit your payment details for admin verification.
        </p>

        {paymentMessage && (
          <div className="mt-5 rounded-xl border border-green-500/20 bg-green-500/10 p-3 text-sm text-green-600">
            {paymentMessage}
          </div>
        )}

        {paymentError && (
          <div className="mt-5 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
            {paymentError}
          </div>
        )}

        {subscription.status === "suspended" ||
        subscription.status === "cancelled" ? (
          <p className="mt-5 text-sm text-muted-foreground">
            Payment submission is unavailable for this subscription. Please
            contact support.
          </p>
        ) : subscription.payments.some(
            (payment) => payment.status === "pending",
          ) ? (
          <div className="mt-5 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4">
            <div className="flex items-center gap-2 font-semibold text-amber-600">
              <Clock size={18} />
              Payment verification pending
            </div>

            <p className="mt-2 text-sm text-muted-foreground">
              You already have a payment awaiting verification. Please wait for
              the admin to review it before submitting another payment.
            </p>
          </div>
        ) : (
          <form onSubmit={handlePaymentSubmit} className="mt-5 space-y-5">
            <div>
              <label className="mb-2 block text-sm font-medium">
                Payment Amount
              </label>

              <div className="rounded-xl border border-border bg-muted/40 px-4 py-3">
                <span className="text-xl font-bold">
                  Rs. {formatAmount(subscription.monthly_price)}
                </span>
                <span className="ml-2 text-sm text-muted-foreground">
                  / {subscription.duration_days} days
                </span>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="font-semibold text-foreground">
                Payment Account Details
              </h3>

              {/* JazzCash */}
              <div className="rounded-lg border p-4 space-y-2">
                <p className="font-semibold text-foreground">JazzCash</p>

                <p className="text-sm text-muted-foreground">
                  Account Title: {PAYMENT_ACCOUNT_TITLE}
                </p>

                <div className="flex items-center justify-between gap-3">
                  <p className="font-medium">{JAZZCASH_NUMBER}</p>

                  <button
                    type="button"
                    onClick={() =>
                      handleCopyNumber("jazzcash", JAZZCASH_NUMBER)
                    }
                    className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-gray-50"
                  >
                    {copiedMethod === "jazzcash" ? (
                      <>
                        <Check size={16} />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy size={16} />
                        Copy Number
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Easypaisa */}
              <div className="rounded-lg border p-4 space-y-2">
                <p className="font-semibold text-gray-900">Easypaisa</p>

                <p className="text-sm text-gray-500">
                  Account Title: {PAYMENT_ACCOUNT_TITLE}
                </p>

                <div className="flex items-center justify-between gap-3">
                  <p className="font-medium">{EASYPAISA_NUMBER}</p>

                  <button
                    type="button"
                    onClick={() =>
                      handleCopyNumber("easypaisa", EASYPAISA_NUMBER)
                    }
                    className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-gray-50"
                  >
                    {copiedMethod === "easypaisa" ? (
                      <>
                        <Check size={16} />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy size={16} />
                        Copy Number
                      </>
                    )}
                  </button>
                </div>
              </div>

              <p className="text-sm text-amber-700">
                After sending your payment, enter the transaction reference
                below and submit it for verification.
              </p>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(event) =>
                  setPaymentMethod(
                    event.target.value as "jazzcash" | "easypaisa",
                  )
                }
                disabled={submitting}
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary"
              >
                <option value="jazzcash">JazzCash</option>
                <option value="easypaisa">Easypaisa</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Transaction Reference Number
              </label>

              <input
                type="text"
                value={transactionReference}
                onChange={(event) =>
                  setTransactionReference(event.target.value)
                }
                maxLength={150}
                required
                disabled={submitting}
                placeholder="Enter your transaction ID"
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary"
              />

              <p className="mt-1 text-xs text-muted-foreground">
                Enter the transaction ID shown in your payment confirmation.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting || !transactionReference.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {submitting ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <Send size={17} />
                  Submit Payment
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
