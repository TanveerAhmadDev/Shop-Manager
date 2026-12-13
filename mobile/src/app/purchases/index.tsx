import { router, useFocusEffect } from "expo-router";
import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  Plus,
  Search,
  ShoppingBag,
  X,
} from "lucide-react-native";
import { memo, useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import ScrollToTopButton from "@/components/ScrollToTopButton";
import { getPurchases, PurchaseRecord } from "@/database/purchase-database";
import { useTheme } from "@/theme/ThemeContext";

type ThemeColors = ReturnType<typeof useTheme>["colors"];
type Styles = ReturnType<typeof createStyles>;

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function formatMoney(amount: number) {
  return `Rs. ${(amount / 100).toLocaleString("en-PK", {
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(date: string) {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date || "-";

  return parsed.toLocaleDateString("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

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
/*  Purchase card                                                              */
/* -------------------------------------------------------------------------- */

const PurchaseCard = memo(function PurchaseCard({
  item,
  colors,
  styles,
}: {
  item: PurchaseRecord;
  colors: ThemeColors;
  styles: Styles;
}) {
  const received = item.status === "received";
  const badge = received
    ? {
        background: colors.successSoft,
        text: colors.success,
        label: "Received",
      }
    : {
        background: colors.dangerSoft,
        text: colors.danger,
        label: "Cancelled",
      };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Purchase ${item.purchase_number}, ${badge.label}, ${item.total_quantity} units, ${formatMoney(item.total_amount_paisa)}`}
      accessibilityHint="Opens purchase details"
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && Platform.OS === "ios" && styles.pressed,
      ]}
      onPress={() =>
        router.push({
          pathname: "/purchases/[id]",
          params: { id: String(item.id) },
        })
      }
    >
      <View style={styles.cardTop}>
        <View
          style={[styles.cardIcon, { backgroundColor: colors.iconBackground }]}
        >
          <ShoppingBag size={21} color={colors.primary} />
        </View>

        <View style={styles.flexShrink}>
          <Text
            style={[styles.purchaseNumber, { color: colors.text }]}
            numberOfLines={1}
          >
            {item.purchase_number}
          </Text>
          <View style={styles.metaRow}>
            <CalendarDays size={12} color={colors.textSecondary} />
            <Text style={[styles.caption, { color: colors.textSecondary }]}>
              {formatDate(item.purchase_date)}
            </Text>
          </View>
        </View>

        <View style={[styles.badge, { backgroundColor: badge.background }]}>
          <Text style={[styles.badgeText, { color: badge.text }]}>
            {badge.label}
          </Text>
        </View>

        <ChevronRight size={18} color={colors.textSecondary} />
      </View>

      <View style={[styles.divider, { backgroundColor: colors.border }]} />

      <View style={styles.cardBottom}>
        <View>
          <Text style={[styles.caption, { color: colors.textSecondary }]}>
            {item.total_quantity} {item.total_quantity === 1 ? "unit" : "units"}
            , {item.product_types}{" "}
            {item.product_types === 1 ? "product type" : "product types"}
          </Text>
        </View>

        <Text style={[styles.amount, { color: colors.primary }]}>
          {formatMoney(item.total_amount_paisa)}
        </Text>
      </View>
    </Pressable>
  );
});

/* -------------------------------------------------------------------------- */
/*  Screen                                                                     */
/* -------------------------------------------------------------------------- */

export default function PurchasesScreen() {
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const listRef = useRef<FlatList<PurchaseRecord>>(null);

  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const loadPurchases = useCallback(() => {
    try {
      const result = getPurchases(search);
      setPurchases(result);
    } catch (error) {
      console.error("Failed to load purchases:", error);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadPurchases();
    }, [loadPurchases]),
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadPurchases();
    setTimeout(() => setRefreshing(false), 400);
  }, [loadPurchases]);

  const totalSpending = useMemo(
    () =>
      purchases.reduce(
        (total, purchase) => total + purchase.total_amount_paisa,
        0,
      ),
    [purchases],
  );

  const totalUnits = useMemo(
    () => purchases.reduce((total, item) => total + item.total_quantity, 0),
    [purchases],
  );

  const isSearching = search.trim().length > 0;

  const renderItem = useCallback(
    ({ item }: { item: PurchaseRecord }) => (
      <PurchaseCard item={item} colors={colors} styles={styles} />
    ),
    [colors, styles],
  );

  const keyExtractor = useCallback(
    (item: PurchaseRecord) => String(item.id),
    [],
  );

  const listHeader = (
    <View>
      {/* Spending summary */}
      <View style={[styles.statsCard, { backgroundColor: colors.primary }]}>
        <Text style={styles.statsLabel}>
          {isSearching ? "Spending in results" : "Total spending"}
        </Text>
        <Text
          style={styles.statsValue}
          numberOfLines={1}
          adjustsFontSizeToFit
          accessibilityLabel={`Total spending ${formatMoney(totalSpending)}`}
        >
          {formatMoney(totalSpending)}
        </Text>

        <View style={styles.statsDivider} />

        <View style={styles.statsBottom}>
          <View style={styles.statsColumn}>
            <Text style={styles.statsSmallLabel}>Purchases</Text>
            <Text style={styles.statsSmall}>{purchases.length}</Text>
          </View>
          <View style={styles.statsColumn}>
            <Text style={styles.statsSmallLabel}>Units bought</Text>
            <Text style={styles.statsSmall}>{totalUnits}</Text>
          </View>
        </View>
      </View>

      <View style={styles.listHeading}>
        <View style={styles.row}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {isSearching ? "Results" : "Purchase history"}
          </Text>
          <Text style={[styles.count, { color: colors.textSecondary }]}>
            {purchases.length} {purchases.length === 1 ? "record" : "records"}
          </Text>
        </View>
      </View>
    </View>
  );

  const listEmpty = loading ? (
    <ActivityIndicator
      size="large"
      color={colors.primary}
      style={styles.loader}
    />
  ) : (
    <View
      style={[
        styles.emptyContainer,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View
        style={[styles.emptyIcon, { backgroundColor: colors.iconBackground }]}
      >
        <ShoppingBag size={26} color={colors.primary} />
      </View>

      <Text style={[styles.emptyTitle, { color: colors.text }]}>
        {isSearching ? "No purchases match your search" : "No purchases yet"}
      </Text>

      <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
        {isSearching
          ? "Check the purchase number and try again."
          : "Purchases you record will show up here."}
      </Text>

      <Pressable
        onPress={
          isSearching
            ? () => setSearch("")
            : () => router.push("/purchases/new")
        }
        style={({ pressed }) => [
          styles.emptyButton,
          { backgroundColor: colors.primary },
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
      >
        {!isSearching && <Plus size={17} color={colors.onPrimary} />}
        <Text style={styles.emptyButtonText}>
          {isSearching ? "Clear search" : "Add first purchase"}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      {/* Fixed header */}
      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={8}
        >
          <ArrowLeft size={20} color={colors.primary} />
        </Pressable>

        <View style={styles.flexShrink}>
          <Text
            style={[styles.title, { color: colors.text }]}
            accessibilityRole="header"
          >
            Purchases
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Your stock purchases
          </Text>
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.addButton,
            { backgroundColor: colors.primary },
            pressed && styles.pressed,
          ]}
          onPress={() => router.push("/purchases/new")}
          accessibilityRole="button"
          accessibilityLabel="New purchase"
        >
          <Plus size={18} color={colors.onPrimary} />
          <Text style={styles.addButtonText}>New</Text>
        </Pressable>
      </View>

      <View
        style={[
          styles.searchContainer,
          {
            backgroundColor: colors.inputBackground,
            borderColor: colors.border,
          },
        ]}
      >
        <Search size={18} color={colors.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Search purchase number"
          placeholderTextColor={colors.textSecondary}
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="never"
          accessibilityLabel="Search purchases"
        />
        {search.length > 0 && (
          <Pressable
            onPress={() => setSearch("")}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <X size={18} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>

      <FlatList
        ref={listRef}
        data={loading ? [] : purchases}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.listContent}
        onScroll={(e) => setShowScrollTop(e.nativeEvent.contentOffset.y > 300)}
        scrollEventThrottle={32}
        initialNumToRender={8}
        windowSize={9}
        removeClippedSubviews={Platform.OS === "android"}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      />

      <ScrollToTopButton
        visible={showScrollTop}
        onPress={() =>
          listRef.current?.scrollToOffset({ offset: 0, animated: true })
        }
      />
    </SafeAreaView>
  );
}

/* -------------------------------------------------------------------------- */
/*  Styles                                                                     */
/* -------------------------------------------------------------------------- */

const H_PAD = 18;

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },
    row: { flexDirection: "row", alignItems: "center", gap: 8 },
    flexShrink: { flex: 1, minWidth: 0 },
    pressed: { opacity: 0.8, transform: [{ scale: 0.985 }] },

    /* Header */
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: H_PAD,
      marginTop: 8,
      marginBottom: 14,
    },
    backButton: {
      width: 44,
      height: 44,
      borderRadius: 12,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },
    title: { fontSize: 26, fontWeight: "700", letterSpacing: -0.4 },
    subtitle: { fontSize: 13, marginTop: 1 },
    addButton: {
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: 12,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    addButtonText: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: "600",
    },

    /* Search */
    searchContainer: {
      height: 48,
      marginHorizontal: H_PAD,
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderRadius: 12,
      paddingHorizontal: 14,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    searchInput: {
      flex: 1,
      fontSize: 15,
      paddingVertical: Platform.OS === "android" ? 0 : 2,
    },

    /* List */
    listContent: {
      paddingHorizontal: H_PAD,
      paddingTop: 14,
      paddingBottom: 40,
      flexGrow: 1,
    },

    /* Summary */
    statsCard: {
      borderRadius: 16,
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 14,
      marginBottom: 18,
      ...elevation,
    },
    statsLabel: { color: colors.onHeader, fontSize: 13, fontWeight: "500" },
    statsValue: {
      color: colors.onPrimary,
      fontSize: 30,
      fontWeight: "700",
      letterSpacing: -0.5,
      marginTop: 4,
      fontVariant: ["tabular-nums"],
    },
    statsDivider: {
      height: StyleSheet.hairlineWidth * 2,
      backgroundColor: "rgba(255,255,255,0.28)",
      marginVertical: 12,
    },
    statsBottom: { flexDirection: "row", gap: 14 },
    statsColumn: { flex: 1 },
    statsSmallLabel: { color: colors.onHeader, fontSize: 11 },
    statsSmall: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: "700",
      marginTop: 4,
      fontVariant: ["tabular-nums"],
    },

    listHeading: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    sectionTitle: { fontSize: 17, fontWeight: "700", letterSpacing: -0.2 },
    count: { fontSize: 13 },

    /* Card */
    card: {
      borderRadius: 14,
      padding: 14,
      borderWidth: StyleSheet.hairlineWidth * 2,
      marginBottom: 12,
      overflow: Platform.OS === "android" ? "hidden" : "visible",
      ...elevation,
    },
    cardTop: { flexDirection: "row", alignItems: "center", gap: 10 },
    cardIcon: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
    },
    purchaseNumber: { fontSize: 15, fontWeight: "700", letterSpacing: -0.1 },
    metaRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      marginTop: 3,
    },
    caption: { fontSize: 12 },
    badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
    badgeText: { fontSize: 11, fontWeight: "600" },
    divider: { height: StyleSheet.hairlineWidth * 2, marginVertical: 12 },
    cardBottom: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    amount: {
      fontSize: 16,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },

    /* Loading / empty */
    loader: { marginTop: 60 },
    emptyContainer: {
      alignItems: "center",
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth * 2,
      paddingVertical: 32,
      paddingHorizontal: 24,
    },
    emptyIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyTitle: { fontSize: 16, fontWeight: "700", marginTop: 14 },
    emptyText: {
      fontSize: 13,
      lineHeight: 19,
      marginTop: 6,
      textAlign: "center",
    },
    emptyButton: {
      marginTop: 18,
      minHeight: 44,
      paddingHorizontal: 22,
      borderRadius: 10,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
    },
    emptyButtonText: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: "600",
    },
  });
}
