"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  RefreshCw,
  CheckCircle,
} from "lucide-react";

import {
  deletePendingProductUpdate,
  deletePendingSale,
  getOfflineShopId,
  getPendingProductUpdates,
  getPendingSales,
  setPendingFailure,
  type PendingProductUpdate,
  type PendingSale,
  type PendingStore,
} from "@/lib/offline-db";

import { syncPendingChanges } from "@/lib/offline-sync";

interface OfflineSyncProviderProps {
  children: React.ReactNode;
}

// A queued change the backend rejected, prepared for display.
interface FailedChange {
  store: PendingStore;
  key: string;
  queuedAt: number;
  title: string;
  details: string;
  reason: string;
}

function describeFailedChanges(
  products: PendingProductUpdate[],
  sales: PendingSale[],
): FailedChange[] {
  const failed: FailedChange[] = [];

  for (const sale of sales) {
    if (!sale.failure) continue;

    const customer = sale.body.customer?.customer_name;
    const items = sale.body.items
      .map((item) =>
        "model_number" in item ? item.model_number : item.product_code,
      )
      .join(", ");
    const received = sale.body.payment?.amount ?? 0;

    failed.push({
      store: "pending-sales",
      key: sale.key,
      queuedAt: sale.queuedAt,
      title: customer ? `Sale for ${customer}` : "Sale",
      details: `${items} · Received: ${received.toLocaleString()}`,
      reason: sale.failure.message,
    });
  }

  for (const product of products) {
    if (!product.failure) continue;

    failed.push({
      store: "pending-product-updates",
      key: product.key,
      queuedAt: product.queuedAt,
      title: `Product update: ${product.body.product_name}`,
      details: "",
      reason: product.failure.message,
    });
  }

  return failed;
}

export default function OfflineSyncProvider({
  children,
}: OfflineSyncProviderProps) {
  const queryClient = useQueryClient();

  const [isOnline, setIsOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const [pendingProducts, setPendingProducts] = useState(0);
  const [pendingSales, setPendingSales] = useState(0);

  const [failedChanges, setFailedChanges] = useState<FailedChange[]>([]);

  const [lastSyncedProducts, setLastSyncedProducts] = useState(0);
  const [lastSyncedSales, setLastSyncedSales] = useState(0);

  const pendingCount = pendingProducts + pendingSales;
  const lastSyncedCount = lastSyncedProducts + lastSyncedSales;

  useEffect(() => {
    let mounted = true;
    let currentShopId: string | null = null;
    let syncInProgress = false;

    // ----------------------------------------
    // Refresh pending queue counts
    // ----------------------------------------

    async function refreshPendingCount() {
      if (!currentShopId) return;

      try {
        const [products, sales] = await Promise.all([
          getPendingProductUpdates(currentShopId),
          getPendingSales(currentShopId),
        ]);

        if (mounted) {
          setPendingProducts(products.filter((item) => !item.failure).length);
          setPendingSales(sales.filter((item) => !item.failure).length);
          setFailedChanges(describeFailedChanges(products, sales));
        }
      } catch (error) {
        console.error("Unable to read pending offline changes:", error);
      }
    }

    // ----------------------------------------
    // Synchronize pending changes
    // ----------------------------------------

    async function synchronize() {
      if (!mounted || !currentShopId || !navigator.onLine) return;

      // Avoid duplicate synchronization attempts.
      if (syncInProgress) return;

      syncInProgress = true;
      setSyncing(true);

      try {
        const result = await syncPendingChanges(currentShopId);

        if (!mounted) return;

        await refreshPendingCount();

        if (!mounted) return;

        setLastSyncedProducts(result.syncedProducts);
        setLastSyncedSales(result.syncedSales);

        // Refresh application data after successful synchronization.
        if (result.syncedProducts > 0) {
          await Promise.all([
            queryClient.invalidateQueries({
              queryKey: ["products", currentShopId],
            }),
            queryClient.invalidateQueries({
              queryKey: ["product", currentShopId],
            }),
          ]);
        }

        if (result.syncedSales > 0) {
          await Promise.all([
            queryClient.invalidateQueries({
              queryKey: ["sales", currentShopId],
            }),
            queryClient.invalidateQueries({
              queryKey: ["inventory", currentShopId],
            }),
          ]);
        }
      } catch (error) {
        console.error("Global offline synchronization failed:", error);

        await refreshPendingCount();
      } finally {
        syncInProgress = false;

        if (mounted) {
          setSyncing(false);
        }
      }
    }

    // ----------------------------------------
    // Initialize provider
    // ----------------------------------------

    async function initialize() {
      try {
        currentShopId = await getOfflineShopId();

        if (!mounted || !currentShopId) return;

        await refreshPendingCount();

        // Synchronize pending changes when dashboard opens.
        if (navigator.onLine) {
          await synchronize();
        }
      } catch (error) {
        console.error("Offline sync initialization failed:", error);
      }
    }

    // ----------------------------------------
    // Browser online/offline events
    // ----------------------------------------

    function handleOnline() {
      setIsOnline(true);
      void synchronize();
    }

    function handleOffline() {
      setIsOnline(false);
    }

    // Fired when another component saves offline changes.
    function handleOfflineDataChanged() {
      void refreshPendingCount();

      if (navigator.onLine) {
        void synchronize();
      }
    }

    setIsOnline(navigator.onLine);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    window.addEventListener("offline-data-changed", handleOfflineDataChanged);

    void initialize();

    return () => {
      mounted = false;

      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);

      window.removeEventListener(
        "offline-data-changed",
        handleOfflineDataChanged,
      );
    };
  }, [queryClient]);

  // The offline-data-changed event refreshes the counts and starts a sync.
  async function retryFailedChange(change: FailedChange) {
    try {
      await setPendingFailure(
        change.store,
        change.key,
        change.queuedAt,
        undefined,
      );

      window.dispatchEvent(new Event("offline-data-changed"));
    } catch (error) {
      console.error("Unable to retry the offline change:", error);
    }
  }

  async function discardFailedChange(change: FailedChange) {
    const confirmed = window.confirm(
      `Permanently delete this unsynchronized change?\n\n${change.title}\n${change.details}\n\nIt was never saved on the server and cannot be recovered.`,
    );

    if (!confirmed) return;

    try {
      if (change.store === "pending-sales") {
        await deletePendingSale(change.key);
      } else {
        await deletePendingProductUpdate(change.key);

        // Replace the locally edited values with the server's values.
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["products"] }),
          queryClient.invalidateQueries({ queryKey: ["product"] }),
        ]);
      }
    } catch (error) {
      console.error("Unable to discard the offline change:", error);
    } finally {
      window.dispatchEvent(new Event("offline-data-changed"));
    }
  }

  return (
    <>
      {children}

      {/* Changes the backend rejected. Placed above the status box. */}
      {failedChanges.length > 0 && (
        <div
          role="alert"
          className="fixed bottom-24 right-4 z-50 max-h-[50vh] w-80 max-w-[calc(100%-2rem)] overflow-y-auto rounded-xl border border-red-200 bg-card p-4 text-sm shadow-lg"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={18} className="shrink-0 text-red-600" />

            <p className="font-semibold text-foreground">
              {failedChanges.length} change(s) could not be saved
            </p>
          </div>

          <ul className="mt-3 space-y-3">
            {failedChanges.map((change) => (
              <li
                key={`${change.store}:${change.key}`}
                className="border-t border-border pt-3"
              >
                <p className="break-words font-medium text-foreground">
                  {change.title}
                </p>

                {change.details && (
                  <p className="break-words text-xs text-muted-foreground">
                    {change.details}
                  </p>
                )}

                <p className="mt-1 break-words text-xs text-red-600">
                  {change.reason}
                </p>

                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    disabled={!isOnline || syncing}
                    onClick={() => void retryFailedChange(change)}
                    className="rounded-lg border border-border px-3 py-1 text-xs font-medium text-foreground disabled:opacity-50"
                  >
                    Retry
                  </button>

                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => void discardFailedChange(change)}
                    className="rounded-lg border border-red-200 px-3 py-1 text-xs font-medium text-red-600 disabled:opacity-50"
                  >
                    Discard
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Global offline synchronization status */}
      {(!isOnline || syncing || pendingCount > 0) && (
        <div className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100%-2rem)] items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-lg">
          {!isOnline ? (
            <>
              <CloudOff size={18} className="shrink-0 text-amber-600" />

              <div>
                <p className="font-semibold text-foreground">You are offline</p>

                <p className="text-xs text-muted-foreground">
                  {pendingProducts} product update(s), {pendingSales} sale(s)
                  pending
                </p>
              </div>
            </>
          ) : syncing ? (
            <>
              <RefreshCw
                size={18}
                className="shrink-0 animate-spin text-blue-600"
              />

              <div>
                <p className="font-semibold text-foreground">Synchronizing...</p>

                <p className="text-xs text-muted-foreground">
                  Sending pending products and sales
                </p>
              </div>
            </>
          ) : pendingCount > 0 ? (
            <>
              <Cloud size={18} className="shrink-0 text-amber-600" />

              <div>
                <p className="font-semibold text-foreground">
                  {pendingCount} pending change(s)
                </p>

                <p className="text-xs text-muted-foreground">
                  {pendingProducts} product update(s), {pendingSales} sale(s)
                  waiting to synchronize
                </p>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* Successful synchronization message */}
      {isOnline && !syncing && lastSyncedCount > 0 && pendingCount === 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl border border-green-200 bg-card px-4 py-3 text-sm shadow-lg">
          <CheckCircle size={18} className="text-green-600" />

          <div>
            <p className="font-medium text-foreground">
              Changes synchronized successfully
            </p>

            <p className="text-xs text-muted-foreground">
              {lastSyncedProducts} product update(s), {lastSyncedSales} sale(s)
            </p>
          </div>
        </div>
      )}
    </>
  );
}
