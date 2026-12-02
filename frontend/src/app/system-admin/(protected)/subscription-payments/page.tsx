"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CreditCard,
  RefreshCw,
  Store,
  User,
  CalendarDays,
  Loader2,
  Clock,
  CheckCircle,
  XCircle,
  X,
  AlertTriangle,
} from "lucide-react";

import { apiRequest } from "@/lib/api";
import { toast } from "@/components/ui/toast";

interface PendingPayment {
  payment_id: string;
  amount: string;
  payment_method: string;
  transaction_reference: string;
  payment_date: string;
  period_start: string;
  period_end: string;
  status: "pending";
  created_at: string;

  subscription_id: string;
  subscription_status: string;
  trial_ends_at: string;
  current_period_end: string | null;

  shop_id: string;
  shop_name: string;
  shop_phone: string;
  shop_email: string;

  owner_id: string | null;
  owner_name: string | null;
  owner_email: string | null;
  owner_phone: string | null;
}

interface PendingPaymentsResponse {
  success: boolean;
  message: string;
  data: PendingPayment[];
}

interface PaymentActionResponse {
  success: boolean;
  message: string;
  data: {
    id: string;
    status: "confirmed" | "rejected";
    rejection_reason?: string;
  };
}

type DialogAction = "confirm" | "reject";

export default function SubscriptionPaymentsPage() {
  const [payments, setPayments] = useState<PendingPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedPayment, setSelectedPayment] = useState<PendingPayment | null>(
    null,
  );

  const [dialogAction, setDialogAction] = useState<DialogAction | null>(null);

  const [rejectionReason, setRejectionReason] = useState("");
  const [processing, setProcessing] = useState(false);

  // Fetch pending payments.
  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest<PendingPaymentsResponse>(
        "/system-admin/subscription-payments/pending",
      );

      setPayments(response.data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to load pending payments.";

      setError(message);

      toast.add({
        title: "Payment loading failed",
        description: message,
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  // Format Pakistani Rupees.
  function formatCurrency(amount: string) {
    return Number(amount).toLocaleString("en-PK", {
      style: "currency",
      currency: "PKR",
      maximumFractionDigits: 0,
    });
  }

  // Format date and time.
  function formatDate(date: string) {
    return new Date(date).toLocaleString("en-PK", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  // Open confirmation dialog.
  function openDialog(payment: PendingPayment, action: DialogAction) {
    setSelectedPayment(payment);
    setDialogAction(action);
    setRejectionReason("");
  }

  // Close dialog.
  function closeDialog() {
    if (processing) return;

    setSelectedPayment(null);
    setDialogAction(null);
    setRejectionReason("");
  }

  // Confirm or reject payment.
  async function handlePaymentAction() {
    if (!selectedPayment || !dialogAction || processing) return;

    if (dialogAction === "reject" && !rejectionReason.trim()) {
      toast.add({
        title: "Rejection reason required",
        description: "Please enter a reason for rejecting this payment.",
        type: "error",
      });
      return;
    }

    if (rejectionReason.trim().length > 500) {
      toast.add({
        title: "Invalid rejection reason",
        description: "Rejection reason cannot exceed 500 characters.",
        type: "error",
      });
      return;
    }

    setProcessing(true);

    try {
      const endpoint =
        dialogAction === "confirm"
          ? `/system-admin/subscription-payments/${selectedPayment.payment_id}/confirm`
          : `/system-admin/subscription-payments/${selectedPayment.payment_id}/reject`;

      const response = await apiRequest<PaymentActionResponse>(endpoint, {
        method: "PATCH",
        ...(dialogAction === "reject"
          ? {
              body: JSON.stringify({
                rejection_reason: rejectionReason.trim(),
              }),
            }
          : {}),
      });

      toast.add({
        title:
          dialogAction === "confirm" ? "Payment confirmed" : "Payment rejected",
        description: response.message,
        type: "success",
      });

      setSelectedPayment(null);
      setDialogAction(null);
      setRejectionReason("");

      await fetchPayments();
    } catch (err) {
      toast.add({
        title:
          dialogAction === "confirm"
            ? "Confirmation failed"
            : "Rejection failed",
        description:
          err instanceof Error
            ? err.message
            : "Unable to process payment. Please try again.",
        type: "error",
      });
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="space-y-7">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Subscription Payments
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Review and manage shop subscription payments.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchPayments}
          disabled={loading}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Pending Payment Count */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400">
            <Clock size={24} />
          </div>

          <div>
            <p className="text-sm text-muted-foreground">Pending Payments</p>

            <h2 className="text-2xl font-bold tabular-nums text-foreground">
              {loading ? "—" : payments.length}
            </h2>
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="flex flex-col gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-red-700 dark:text-red-400">{error}</p>

          <button
            type="button"
            onClick={fetchPayments}
            disabled={loading}
            className="text-left text-sm font-semibold text-red-700 underline underline-offset-4 dark:text-red-400"
          >
            Try again
          </button>
        </div>
      )}

      {/* Loading */}
      {loading ? (
        <div className="flex min-h-48 items-center justify-center gap-3 text-muted-foreground">
          <Loader2 size={22} className="animate-spin" />
          <span className="text-sm">Loading pending payments...</span>
        </div>
      ) : payments.length === 0 && !error ? (
        /* Empty State */
        <div className="rounded-xl border border-border bg-card px-5 py-14 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <CreditCard size={26} />
          </div>

          <h3 className="mt-4 font-semibold text-foreground">
            No Pending Payments
          </h3>

          <p className="mt-1 text-sm text-muted-foreground">
            All submitted subscription payments have been reviewed.
          </p>
        </div>
      ) : (
        /* Payment Cards */
        <div className="space-y-5">
          {payments.map((payment) => (
            <div
              key={payment.payment_id}
              className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
            >
              {/* Card Header */}
              <div className="flex flex-col justify-between gap-3 border-b border-border p-5 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Store size={22} />
                  </div>

                  <div>
                    <h2 className="font-semibold text-foreground">
                      {payment.shop_name}
                    </h2>

                    <p className="text-xs text-muted-foreground">
                      Shop ID: {payment.shop_id}
                    </p>
                  </div>
                </div>

                <span className="inline-flex w-fit items-center gap-2 rounded-full bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  <Clock size={14} />
                  Pending Review
                </span>
              </div>

              <div className="grid gap-6 p-5 md:grid-cols-2">
                {/* Shop Information */}
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-foreground">
                    Shop & Owner Information
                  </h3>

                  <div className="space-y-3 text-sm">
                    <div className="flex items-start gap-3">
                      <User
                        size={17}
                        className="mt-0.5 text-muted-foreground"
                      />

                      <div>
                        <p className="text-muted-foreground">Owner</p>
                        <p className="font-medium text-foreground">
                          {payment.owner_name || "Not available"}
                        </p>
                      </div>
                    </div>

                    <div>
                      <p className="text-muted-foreground">Phone</p>
                      <p className="font-medium text-foreground">
                        {payment.owner_phone ||
                          payment.shop_phone ||
                          "Not available"}
                      </p>
                    </div>

                    <div>
                      <p className="text-muted-foreground">Email</p>
                      <p className="font-medium text-foreground">
                        {payment.owner_email ||
                          payment.shop_email ||
                          "Not available"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Payment Information */}
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-foreground">
                    Payment Information
                  </h3>

                  <div className="space-y-3 text-sm">
                    <div>
                      <p className="text-muted-foreground">Amount</p>
                      <p className="text-xl font-bold text-foreground">
                        {formatCurrency(payment.amount)}
                      </p>
                    </div>

                    <div>
                      <p className="text-muted-foreground">Payment Method</p>
                      <p className="font-medium capitalize text-foreground">
                        {payment.payment_method.replace("_", " ")}
                      </p>
                    </div>

                    <div>
                      <p className="text-muted-foreground">
                        Transaction Reference
                      </p>
                      <p className="font-semibold text-foreground">
                        {payment.transaction_reference}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Submission Details */}
              <div className="flex flex-col gap-3 border-t border-border bg-muted/30 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <CalendarDays size={15} />
                  Submitted: {formatDate(payment.created_at)}
                </div>

                <div className="flex flex-col gap-1 text-xs text-muted-foreground sm:items-end">
                  <span>Paid period (estimated at submission):</span>
                  <span className="font-medium text-foreground">
                    {formatDate(payment.period_start)} –{" "}
                    {formatDate(payment.period_end)}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col gap-3 border-t border-border p-5 sm:flex-row sm:justify-end">
                <p className="text-xs text-muted-foreground sm:mr-auto sm:self-center">
                  Payment verification is required before activation.
                </p>

                <button
                  type="button"
                  onClick={() => openDialog(payment, "confirm")}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-green-600 px-5 text-sm font-semibold text-white transition hover:bg-green-700"
                >
                  <CheckCircle size={17} />
                  Confirm Payment
                </button>

                <button
                  type="button"
                  onClick={() => openDialog(payment, "reject")}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-red-500/30 px-5 text-sm font-semibold text-red-600 transition hover:bg-red-500/10 dark:text-red-400"
                >
                  <XCircle size={17} />
                  Reject Payment
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Confirmation / Rejection Dialog */}
      {selectedPayment && dialogAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeDialog();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-dialog-title"
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl"
          >
            {/* Dialog Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    dialogAction === "confirm"
                      ? "bg-green-500/10 text-green-600"
                      : "bg-red-500/10 text-red-600"
                  }`}
                >
                  {dialogAction === "confirm" ? (
                    <CheckCircle size={23} />
                  ) : (
                    <AlertTriangle size={23} />
                  )}
                </div>

                <div>
                  <h2
                    id="payment-dialog-title"
                    className="text-lg font-bold text-foreground"
                  >
                    {dialogAction === "confirm"
                      ? "Confirm Payment"
                      : "Reject Payment"}
                  </h2>

                  <p className="mt-1 text-sm text-muted-foreground">
                    {dialogAction === "confirm"
                      ? "Are you sure you verified this transaction?"
                      : "Provide a reason for rejecting this payment."}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeDialog}
                disabled={processing}
                className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-accent disabled:opacity-50"
                aria-label="Close dialog"
              >
                <X size={20} />
              </button>
            </div>

            {/* Payment Summary */}
            <div className="mt-6 space-y-3 rounded-xl border border-border bg-muted/30 p-4">
              <div className="flex justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Shop</span>
                <span className="text-right font-semibold text-foreground">
                  {selectedPayment.shop_name}
                </span>
              </div>

              <div className="flex justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Owner</span>
                <span className="text-right font-medium text-foreground">
                  {selectedPayment.owner_name || "Not available"}
                </span>
              </div>

              <div className="flex justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Amount</span>
                <span className="font-bold text-foreground">
                  {formatCurrency(selectedPayment.amount)}
                </span>
              </div>

              <div className="flex justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Method</span>
                <span className="font-medium capitalize text-foreground">
                  {selectedPayment.payment_method.replace("_", " ")}
                </span>
              </div>

              <div className="flex justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Reference</span>
                <span className="break-all text-right font-semibold text-foreground">
                  {selectedPayment.transaction_reference}
                </span>
              </div>
            </div>

            {/* Rejection Reason */}
            {dialogAction === "reject" && (
              <div className="mt-5 space-y-2">
                <label
                  htmlFor="rejection-reason"
                  className="text-sm font-medium text-foreground"
                >
                  Rejection Reason <span className="text-red-500">*</span>
                </label>

                <textarea
                  id="rejection-reason"
                  value={rejectionReason}
                  onChange={(event) => setRejectionReason(event.target.value)}
                  placeholder="Explain why this payment is being rejected..."
                  maxLength={500}
                  rows={4}
                  disabled={processing}
                  className="w-full resize-none rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                />

                <p className="text-right text-xs text-muted-foreground">
                  {rejectionReason.length}/500 characters
                </p>
              </div>
            )}

            {/* Warning */}
            <div className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
              <p className="text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                {dialogAction === "confirm"
                  ? "Confirm only after verifying the transaction. This action activates or extends the shop subscription."
                  : "This action will mark the payment as rejected. The subscription will not be activated by this payment."}
              </p>
            </div>

            {/* Dialog Actions */}
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeDialog}
                disabled={processing}
                className="h-10 rounded-lg border border-border px-5 text-sm font-medium text-foreground transition hover:bg-accent disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handlePaymentAction}
                disabled={
                  processing ||
                  (dialogAction === "reject" &&
                    (!rejectionReason.trim() ||
                      rejectionReason.trim().length > 500))
                }
                className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  dialogAction === "confirm"
                    ? "bg-green-600 hover:bg-green-700"
                    : "bg-red-600 hover:bg-red-700"
                }`}
              >
                {processing ? (
                  <>
                    <Loader2 size={17} className="animate-spin" />
                    Processing...
                  </>
                ) : dialogAction === "confirm" ? (
                  <>
                    <CheckCircle size={17} />
                    Confirm Payment
                  </>
                ) : (
                  <>
                    <XCircle size={17} />
                    Reject Payment
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
