import { useCallback, useEffect, useRef, useState } from "react";
import NetInfo from "@react-native-community/netinfo";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import {
  AlertCircle,
  ArrowDownToLine,
  Boxes,
  CheckCircle2,
  Package,
  ReceiptText,
  RefreshCw,
  Tag,
  Users,
  Wallet,
  X,
} from "lucide-react-native";

import NetworkStatus from "@/components/network-status";
import { db, getShop } from "@/database/database";
import { useTheme } from "@/theme/ThemeContext";

import { syncShop } from "@/services/shop-sync";
import { syncCategories } from "@/services/category-sync";
import { syncProducts } from "@/services/product-sync";
import { syncPurchases } from "@/services/purchase/purchase-sync";
import { downloadProducts } from "@/services/product-download";
import { syncCustomers } from "@/services/customer-sync";
import { syncSales, syncPayments } from "@/services/sales-sync";
import { downloadWarrantyPolicies } from "@/services/warranty-policy-download";
import {
  getDashboardStats,
  type DashboardStats,
} from "@/services/dashboard-stats";
import { syncExpenses } from "@/services/expense-sync";
import { downloadPurchases } from "@/services/purchase/purchase-download";
import { downloadSales } from "@/services/sales-download";
import LoginScreen from "../login";
import { syncSuppliers } from "@/services/sync/suppliers-sync";
import { downloadSuppliers } from "@/services/supplier-download";

import {
  notifySyncStarted,
  notifySyncCompleted,
} from "@/services/daily-sync-notification";
const actions = [
  {
    title: "Add Purchase",
    subtitle: "Record new stock",
    Icon: ArrowDownToLine,
    href: "/purchases/new",
  },
  {
    title: "Expenses",
    subtitle: "Track shop expenses",
    Icon: Wallet,
    href: "/expenses",
  },
  {
    title: "Inventory",
    subtitle: "Manage furniture",
    Icon: Boxes,
    href: "/inventory",
  },
  {
    title: "Customers",
    subtitle: "Customer records",
    Icon: Users,
    href: "/customers",
  },
  {
    title: "Categories",
    subtitle: "Organize products",
    Icon: Tag,
    href: "/categories",
  },
] as const;

type Banner = { type: "success" | "error"; title: string; message?: string };

const EMPTY_STATS: DashboardStats = {
  todaySalesPaisa: 0,
  stockItems: 0,
  customers: 0,
  pendingBalancePaisa: 0,
};

export function formatRupees(paisa: number): string {
  return Math.round(paisa / 100).toLocaleString("en-PK");
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString("en-PK", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function HomeScreen() {
  const { colors } = useTheme();
  const styles = createStyles(colors);

  const [shopLoaded, setShopLoaded] = useState(false);
  const [shop, setShop] = useState<ReturnType<typeof getShop>>(null);
  const [stats, setStats] = useState<DashboardStats>(EMPTY_STATS);

  const [syncing, setSyncing] = useState(false);
  const [lastSynced, setLastSynced] = useState<Date | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);

  const [isOnline, setIsOnline] = useState(true);

  // Read everything from the local database
  const loadLocalData = useCallback(() => {
    try {
      setShop(getShop());
      setStats(getDashboardStats());
    } catch (error) {
      console.error("Could not load dashboard:", error);
    } finally {
      setShopLoaded(true);
    }
  }, []);

  // Refresh whenever the dashboard becomes visible
  useFocusEffect(
    useCallback(() => {
      loadLocalData();
    }, [loadLocalData]),
  );

  const syncLock = useRef(false);

  // Track the previous connection state to detect internet returning.
  const wasOnline = useRef(false);

  const handleSync = useCallback(async () => {
    // Prevent manual and automatic sync from running together.
    if (syncLock.current) return;

    syncLock.current = true;

    try {
      // Check whether there is anything waiting to synchronize.
      const pendingQueue = db.getFirstSync<{ count: number }>(
        "SELECT COUNT(*) AS count FROM sync_queue;",
      );

      if (!pendingQueue || pendingQueue.count === 0) {
        setBanner({
          type: "success",
          title: "Already synced",
          message: "Your data is already synced. Nothing to upload.",
        });

        return;
      }

      setSyncing(true);
      setBanner(null);

      // Notify the current user that cloud sync is starting.
      await notifySyncStarted();

      await syncShop();

      const currentShop = getShop();

      const categoryResult = await syncCategories();
      const productResult = await syncProducts();

      await downloadProducts();

      if (currentShop) {
        await downloadWarrantyPolicies();
      }

      const customerResult = await syncCustomers();

      // Suppliers must sync before purchases.
      const supplierResult = await syncSuppliers();
      await downloadSuppliers();

      const purchaseResult = await syncPurchases();
      await downloadPurchases();

      // Upload pending sales first so every sale gets a cloud ID.
      const salesResult = await syncSales();

      // Upload additional payments after their sales exist in the cloud.
      const paymentResult = await syncPayments();

      // Download updated sales and balances.
      await downloadSales();

      const expenseResult = await syncExpenses();

      const failures = [
        { label: "categories", count: categoryResult.failed },
        { label: "products", count: productResult.failed },
        { label: "customers", count: customerResult.failed },
        { label: "suppliers", count: supplierResult.failed },
        { label: "purchases", count: purchaseResult.failed },
        { label: "sales", count: salesResult.failed },
        { label: "expenses", count: expenseResult.failed },
        { label: "payments", count: paymentResult.failed },
      ].filter((item) => item.count > 0);

      // Notify the current user about the synchronization result.
      await notifySyncCompleted(failures.length);

      setLastSynced(new Date());

      if (failures.length === 0) {
        setBanner({
          type: "success",
          title: "Everything is up to date",
        });
      } else {
        setBanner({
          type: "error",
          title: "Some items could not sync",
          message:
            failures.map((f) => `${f.count} ${f.label}`).join(", ") +
            ". They will be retried on the next sync.",
        });
      }
    } catch (error) {
      console.error("Sync failed:", error);

      await notifySyncCompleted(1);

      setBanner({
        type: "error",
        title: "Sync failed",
        message: "Check your internet connection and try again.",
      });
    } finally {
      loadLocalData();
      setSyncing(false);
      syncLock.current = false;
    }
  }, [loadLocalData]);

  // Automatically dismiss sync result message after 10 seconds.
  useEffect(() => {
    if (!banner) return;

    const timer = setTimeout(() => {
      setBanner(null);
    }, 10000);

    return () => {
      clearTimeout(timer);
    };
  }, [banner]);

  // Automatically synchronize when internet becomes available.
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online =
        state.isConnected === true && state.isInternetReachable !== false;

      setIsOnline(online);

      if (online && !wasOnline.current) {
        wasOnline.current = true;

        console.log("Internet connection restored. Starting automatic sync.");

        void handleSync();
      }

      if (!online) {
        wasOnline.current = false;
      }
    });

    return unsubscribe;
  }, [handleSync]);

  if (!shopLoaded) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
          Loading Shop-Manage...
        </Text>
      </View>
    );
  }

  if (!shop) {
    return <LoginScreen />;
  }

  const hasPending = stats.pendingBalancePaisa > 0;
  const today = new Date().toLocaleDateString("en-PK", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Top bar: the safe area is painted navy so it blends with the header */}
      <SafeAreaView edges={["top"]} style={styles.topBarSafe}>
        <View style={[styles.topBar, { justifyContent: "space-between" }]}>
          <View style={[styles.brandIcon, { backgroundColor: colors.primary }]}>
            <Package size={20} color={colors.onPrimary} />
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <NetworkStatus />

            <Pressable
              onPress={handleSync}
              disabled={syncing}
              accessibilityRole="button"
              accessibilityLabel="Sync data"
              hitSlop={8}
              style={({ pressed }) => [
                styles.syncButton,
                pressed && { opacity: 0.7 },
              ]}
            >
              {syncing ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <RefreshCw size={18} color={colors.onPrimary} />
              )}
            </Pressable>
          </View>
        </View>
      </SafeAreaView>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={syncing}
            onRefresh={handleSync}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Hero: greeting + today's sales */}
        <View style={styles.hero}>
          <Text style={styles.heroGreeting}>
            {shop.shop_name.trim().toUpperCase()}
          </Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroDate}>{today}</Text>
          </View>

          <View style={styles.heroSales}>
            {/* <View style={styles.heroSalesIcon}>
              <Wallet size={20} color={colors.onPrimary} />
            </View> */}
            <View style={{ flex: 1 }}>
              <Text style={styles.heroSalesLabel}>Today's sales</Text>
              <Text
                style={styles.heroSalesValue}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                Rs. {formatRupees(stats.todaySalesPaisa)}
              </Text>
            </View>
          </View>

          <Text style={styles.heroSynced}>
            {syncing
              ? "Syncing your data..."
              : !isOnline
                ? "Offline • Your data is saved on this device"
                : lastSynced
                  ? `Last synced at ${formatTime(lastSynced)}`
                  : "Connected • Your data is ready to sync"}
          </Text>
        </View>

        {/* Sync result */}
        {banner && (
          <View
            style={[
              styles.banner,
              banner.type === "success"
                ? styles.bannerSuccess
                : styles.bannerError,
            ]}
          >
            {banner.type === "success" ? (
              <CheckCircle2 size={20} color={colors.success} />
            ) : (
              <AlertCircle size={20} color={colors.danger} />
            )}

            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.bannerTitle,
                  {
                    color:
                      banner.type === "success"
                        ? colors.success
                        : colors.danger,
                  },
                ]}
              >
                {banner.title}
              </Text>
              {banner.message ? (
                <Text style={styles.bannerMessage}>{banner.message}</Text>
              ) : null}
            </View>

            <Pressable
              onPress={() => setBanner(null)}
              hitSlop={10}
              accessibilityLabel="Dismiss message"
            >
              <X size={18} color={colors.textSecondary} />
            </Pressable>
          </View>
        )}

        {/* Metrics */}
        <View style={styles.metricsRow}>
          <Metric
            styles={styles}
            colors={colors}
            icon={<Package size={18} color={colors.primary} />}
            value={String(stats.stockItems)}
            label="Stock items"
          />

          <Metric
            styles={styles}
            colors={colors}
            icon={
              <ReceiptText
                size={18}
                color={hasPending ? colors.warning : colors.primary}
              />
            }
            iconBackground={hasPending ? colors.warningSoft : undefined}
            value={`Rs. ${formatRupees(stats.pendingBalancePaisa)}`}
            label="Pending balance"
          />
        </View>

        {/* Quick actions */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Quick actions
          </Text>

          <View style={styles.grid}>
            {actions.map(({ title, subtitle, Icon, href }) => (
              <Pressable
                key={title}
                onPress={() => router.push(href as any)}
                accessibilityRole="button"
                accessibilityLabel={`${title}. ${subtitle}`}
                style={({ pressed }) => [
                  styles.tile,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <View
                  style={[
                    styles.tileIcon,
                    { backgroundColor: colors.primarySoft },
                  ]}
                >
                  <Icon size={22} color={colors.primary} strokeWidth={1.9} />
                </View>
                <Text style={[styles.tileTitle, { color: colors.text }]}>
                  {title}
                </Text>
                <Text
                  style={[styles.tileSubtitle, { color: colors.textSecondary }]}
                >
                  {subtitle}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <View
            style={[styles.footerLine, { backgroundColor: colors.primary }]}
          />
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            SHOP-MANAGE
          </Text>
          <Text style={[styles.footerSubtext, { color: colors.textSecondary }]}>
            Simple tools. Better business.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

type ThemeColors = ReturnType<typeof useTheme>["colors"];

function Metric({
  styles,
  colors,
  icon,
  value,
  label,
  iconBackground,
}: {
  styles: ReturnType<typeof createStyles>;
  colors: ThemeColors;
  icon: React.ReactNode;
  value: string;
  label: string;
  iconBackground?: string;
}) {
  return (
    <View
      style={[
        styles.metric,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View
        style={[
          styles.metricIcon,
          { backgroundColor: iconBackground ?? colors.iconBackground },
        ]}
      >
        {icon}
      </View>
      <Text
        style={[styles.metricValue, { color: colors.text }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>
        {label}
      </Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1 },

    centered: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
    },
    loadingText: { fontSize: 14 },

    /* ---- Top bar ---- */
    topBarSafe: { backgroundColor: colors.headerBackground },
    topBar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 12,
    },
    brandIcon: {
      width: 36,
      height: 36,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    brandName: {
      color: colors.onHeader,
      fontSize: 14,
      fontWeight: "700",
      letterSpacing: 1,
    },
    syncButton: {
      width: 38,
      height: 38,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "rgba(255,255,255,0.14)",
    },

    scrollContent: { paddingBottom: 36 },

    /* ---- Hero ---- */
    hero: {
      backgroundColor: colors.primary,
      paddingHorizontal: 20,
      paddingTop: 6,
      paddingBottom: 28,
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 24,
    },
    heroGreeting: {
      color: colors.onHeader,
      fontSize: 24,
      fontWeight: "700",
      letterSpacing: -0.3,
    },
    heroDate: { color: colors.onHeaderMuted, fontSize: 13, marginTop: 3 },
    heroSales: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      marginTop: 20,
      padding: 18,
      borderRadius: 20,
      backgroundColor: colors.headerBackground,
    },
    heroSalesIcon: {
      width: 44,
      height: 44,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "rgba(255,255,255,0.22)",
    },
    heroSalesLabel: { color: "rgba(255,255,255,0.88)", fontSize: 13 },
    heroSalesValue: {
      color: colors.onPrimary,
      fontSize: 30,
      fontWeight: "700",
      marginTop: 2,
    },
    heroSynced: { color: colors.onHeaderMuted, fontSize: 12, marginTop: 14 },

    /* ---- Banner ---- */
    banner: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
      marginHorizontal: 20,
      marginTop: 16,
      padding: 14,
      borderRadius: 10,
    },
    bannerSuccess: { backgroundColor: colors.successSoft },
    bannerError: { backgroundColor: colors.dangerSoft },
    bannerTitle: { fontSize: 14, fontWeight: "600" },
    bannerMessage: {
      color: colors.text,
      fontSize: 12,
      lineHeight: 18,
      marginTop: 3,
    },

    /* ---- Metrics ---- */
    metricsRow: {
      flexDirection: "row",
      gap: 10,
      paddingHorizontal: 20,
      marginTop: 18,
    },
    metric: {
      flex: 1,
      alignItems: "center",
      paddingVertical: 16,
      paddingHorizontal: 6,
      borderRadius: 10,
      borderWidth: 1,
    },
    metricIcon: {
      width: 36,
      height: 36,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 10,
    },
    metricValue: { fontSize: 16, fontWeight: "700", maxWidth: "100%" },
    metricLabel: { fontSize: 11, marginTop: 4, textAlign: "center" },

    /* ---- Quick actions ---- */
    section: { paddingHorizontal: 20, marginTop: 28 },
    sectionTitle: { fontSize: 18, fontWeight: "700", marginBottom: 14 },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      rowGap: 12,
    },
    tile: {
      width: "48%",
      padding: 16,
      borderRadius: 18,
      borderWidth: 1,
    },
    tileIcon: {
      width: 44,
      height: 44,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 14,
    },
    tileTitle: { fontSize: 15, fontWeight: "600" },
    tileSubtitle: { fontSize: 12, marginTop: 4 },
    pressed: { opacity: 0.75, transform: [{ scale: 0.97 }] },

    /* ---- Footer ---- */
    footer: { alignItems: "center", marginTop: 34 },
    footerLine: { width: 38, height: 3, borderRadius: 5, marginBottom: 13 },
    footerText: { fontSize: 10, fontWeight: "700", letterSpacing: 1.5 },
    footerSubtext: { fontSize: 11, marginTop: 5 },
  });
