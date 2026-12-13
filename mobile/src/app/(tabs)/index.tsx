import NetInfo from "@react-native-community/netinfo";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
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
  ChevronRight,
  Package,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Tag,
  Users,
  Wallet,
  X,
} from "lucide-react-native";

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
import { syncSaleReturns } from "@/services/sales-returns-sync";

/* -------------------------------------------------------------------------- */
/*  Static data                                                                */
/* -------------------------------------------------------------------------- */

const actions = [
  {
    title: "Add purchase",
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
  {
    title: "Returns",
    subtitle: "Handle returned sales",
    Icon: RotateCcw,
    href: "/sales/returns",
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

/** Soft shadow on iOS, elevation on Android. */
const elevation = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  android: { elevation: 2 },
  default: {},
});

/* -------------------------------------------------------------------------- */
/*  Screen                                                                     */
/* -------------------------------------------------------------------------- */

export default function HomeScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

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
      const localShop = getShop();
      const dashboardStats = getDashboardStats();

      setShop(localShop);
      setStats(dashboardStats);

      console.log("shop:", localShop);
      console.log("shop stats:", dashboardStats);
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
      db.getFirstSync<{ count: number }>(
        "SELECT COUNT(*) AS count FROM sync_queue;",
      );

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

      await syncSaleReturns();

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

  const statusText = syncing
    ? "Syncing your data"
    : !isOnline
      ? "Offline. Saved on this device"
      : lastSynced
        ? `Synced at ${formatTime(lastSynced)}`
        : "Online. Ready to sync";

  const statusDot = syncing ? "#93C5FD" : !isOnline ? "#FBBF24" : "#4ADE80";

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Safe area shares the hero colour so the status bar blends in */}
      <SafeAreaView edges={["top"]} style={styles.topSafe} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={syncing}
            onRefresh={handleSync}
            tintColor={colors.onPrimary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        {/* Hero */}
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.flexShrink}>
              <Text style={styles.heroDate}>
                {greeting()} • {today}
              </Text>
              <Text
                style={styles.heroShop}
                numberOfLines={1}
                accessibilityRole="header"
              >
                {shop.shop_name.trim()}
              </Text>
            </View>

            <Pressable
              onPress={handleSync}
              disabled={syncing}
              accessibilityRole="button"
              accessibilityLabel={syncing ? "Syncing" : "Sync data now"}
              accessibilityState={{ busy: syncing, disabled: syncing }}
              hitSlop={6}
              style={({ pressed }) => [
                styles.syncButton,
                pressed && { opacity: 0.7 },
              ]}
            >
              {syncing ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <RefreshCw size={19} color={colors.onPrimary} />
              )}
            </Pressable>
          </View>

          <View style={styles.heroSales}>
            <Text style={styles.heroSalesLabel}>Today's sales</Text>
            <Text
              style={styles.heroSalesValue}
              numberOfLines={1}
              adjustsFontSizeToFit
              accessibilityLabel={`Today's sales, Rs. ${formatRupees(stats.todaySalesPaisa)}`}
            >
              Rs. {formatRupees(stats.todaySalesPaisa)}
            </Text>

            <View style={styles.statusRow} accessibilityLiveRegion="polite">
              <View
                style={[styles.statusDot, { backgroundColor: statusDot }]}
              />
              <Text style={styles.statusText} numberOfLines={1}>
                {statusText}
              </Text>
            </View>
          </View>
        </View>

        {/* Sync banner */}
        {banner && (
          <View
            accessibilityRole="alert"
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

            <View style={styles.flexShrink}>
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
              hitSlop={12}
              accessibilityRole="button"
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
          <Text
            style={[styles.sectionTitle, { color: colors.text }]}
            accessibilityRole="header"
          >
            Quick actions
          </Text>

          <View style={styles.grid}>
            {actions.map(({ title, subtitle, Icon, href }) => (
              <Pressable
                key={title}
                onPress={() => router.push(href as any)}
                accessibilityRole="button"
                accessibilityLabel={`${title}. ${subtitle}`}
                android_ripple={{ color: colors.border }}
                style={({ pressed }) => [
                  styles.tile,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                  pressed && Platform.OS === "ios" && styles.pressed,
                ]}
              >
                <View style={styles.tileTop}>
                  <View
                    style={[
                      styles.tileIcon,
                      { backgroundColor: colors.primarySoft },
                    ]}
                  >
                    <Icon size={22} color={colors.primary} strokeWidth={1.9} />
                  </View>
                  <ChevronRight size={18} color={colors.textSecondary} />
                </View>

                <Text
                  style={[styles.tileTitle, { color: colors.text }]}
                  numberOfLines={1}
                >
                  {title}
                </Text>
                <Text
                  style={[styles.tileSubtitle, { color: colors.textSecondary }]}
                  numberOfLines={2}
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
            Shop-Manage
          </Text>
          <Text style={[styles.footerSubtext, { color: colors.textSecondary }]}>
            Simple tools. Better business.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*  Metric card                                                                */
/* -------------------------------------------------------------------------- */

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
      accessible
      accessibilityLabel={`${label}: ${value}`}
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

/* -------------------------------------------------------------------------- */
/*  Styles                                                                     */
/* -------------------------------------------------------------------------- */

const H_PAD = 20;

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1 },
    flexShrink: { flex: 1, minWidth: 0 },
    pressed: { opacity: 0.75, transform: [{ scale: 0.97 }] },

    centered: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
    },
    loadingText: { fontSize: 14 },

    topSafe: { backgroundColor: colors.primary },
    scrollContent: { paddingBottom: 40 },

    /* Hero */
    hero: {
      backgroundColor: colors.primary,
      paddingHorizontal: H_PAD,
      paddingTop: 10,
      paddingBottom: 22,
      borderBottomLeftRadius: 28,
      borderBottomRightRadius: 28,
    },
    heroTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    heroDate: { color: colors.onHeader, fontSize: 13, opacity: 0.85 },
    heroShop: {
      color: colors.onPrimary,
      fontSize: 24,
      fontWeight: "700",
      letterSpacing: -0.4,
      marginTop: 3,
    },
    syncButton: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "rgba(255,255,255,0.16)",
    },
    heroSales: {
      marginTop: 18,
      paddingHorizontal: 18,
      paddingVertical: 16,
      borderRadius: 18,
      backgroundColor: "rgba(255,255,255,0.14)",
    },
    heroSalesLabel: { color: colors.onHeader, fontSize: 13, opacity: 0.9 },
    heroSalesValue: {
      color: colors.onPrimary,
      fontSize: 34,
      fontWeight: "700",
      letterSpacing: -0.6,
      marginTop: 4,
      fontVariant: ["tabular-nums"],
    },
    statusRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      marginTop: 12,
    },
    statusDot: { width: 8, height: 8, borderRadius: 4 },
    statusText: { color: colors.onHeader, fontSize: 12, opacity: 0.9, flex: 1 },

    /* Banner */
    banner: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
      marginHorizontal: H_PAD,
      marginTop: 16,
      padding: 14,
      borderRadius: 12,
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

    /* Metrics */
    metricsRow: {
      flexDirection: "row",
      gap: 12,
      paddingHorizontal: H_PAD,
      marginTop: 18,
    },
    metric: {
      flex: 1,
      minWidth: 0,
      padding: 14,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth * 2,
      ...elevation,
    },
    metricIcon: {
      width: 36,
      height: 36,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 12,
    },
    metricValue: {
      fontSize: 19,
      fontWeight: "700",
      letterSpacing: -0.3,
      fontVariant: ["tabular-nums"],
    },
    metricLabel: { fontSize: 12, marginTop: 3 },

    /* Quick actions */
    section: { paddingHorizontal: H_PAD, marginTop: 28 },
    sectionTitle: {
      fontSize: 18,
      fontWeight: "700",
      letterSpacing: -0.2,
      marginBottom: 14,
    },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
    tile: {
      flexBasis: "45%",
      flexGrow: 1,
      minHeight: 124,
      padding: 14,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth * 2,
      overflow: Platform.OS === "android" ? "hidden" : "visible",
      ...elevation,
    },
    tileTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 14,
    },
    tileIcon: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
    },
    tileTitle: { fontSize: 15, fontWeight: "600" },
    tileSubtitle: { fontSize: 12, marginTop: 3, lineHeight: 17 },

    /* Footer */
    footer: { alignItems: "center", marginTop: 36 },
    footerLine: { width: 38, height: 3, borderRadius: 5, marginBottom: 13 },
    footerText: { fontSize: 12, fontWeight: "700", letterSpacing: 0.6 },
    footerSubtext: { fontSize: 11, marginTop: 5 },
  });
