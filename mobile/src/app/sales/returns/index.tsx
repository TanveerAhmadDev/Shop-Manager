import * as SecureStore from "expo-secure-store";
import { router, useFocusEffect } from "expo-router";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  RotateCcw,
  Search,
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
import { API_URL } from "@/services/auth";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";

type SaleReturn = {
  id: string;
  return_number: string;
  return_type: "refund" | "exchange";
  status: string;
  return_date: string;
  return_total: number | string;
  reason: string | null;
  original_sale?: {
    sale_number?: string;
  };
  customer?: {
    name?: string | null;
  } | null;
};

type Styles = ReturnType<typeof createStyles>;

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const formatMoney = (value: number | string) => {
  const amount = Number(value || 0);

  return `Rs. ${amount.toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
};

const formatDate = (value: string) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const capitalize = (value: string) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1).toLowerCase() : "";

function getStatusColors(status: string, colors: ThemeColors) {
  switch (status?.toLowerCase()) {
    case "completed":
      return { background: colors.successSoft, text: colors.success };
    case "pending":
      return { background: colors.warningSoft, text: colors.warning };
    case "rejected":
    case "cancelled":
      return { background: colors.dangerSoft, text: colors.danger };
    default:
      return {
        background: colors.surfaceSecondary,
        text: colors.textSecondary,
      };
  }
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
/*  Return card                                                                */
/* -------------------------------------------------------------------------- */

const ReturnCard = memo(function ReturnCard({
  item,
  colors,
  styles,
}: {
  item: SaleReturn;
  colors: ThemeColors;
  styles: Styles;
}) {
  const badge = getStatusColors(item.status, colors);
  const typeLabel = item.return_type === "refund" ? "Refund" : "Exchange";
  const customer = item.customer?.name || "Walk-in customer";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Return ${item.return_number}, ${capitalize(item.status)}, ${typeLabel}, ${formatMoney(item.return_total)}`}
      accessibilityHint="Opens return details"
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && Platform.OS === "ios" && styles.pressed,
      ]}
      onPress={() =>
        router.push({
          pathname: "/sales/returns/[returnId]",
          params: { returnId: item.id },
        })
      }
    >
      <View style={styles.cardTop}>
        <View
          style={[
            styles.returnIcon,
            { backgroundColor: colors.iconBackground },
          ]}
        >
          <RotateCcw size={20} color={colors.primary} />
        </View>

        <View style={styles.flexShrink}>
          <Text
            style={[styles.returnNumber, { color: colors.text }]}
            numberOfLines={1}
          >
            {item.return_number}
          </Text>
          <Text style={[styles.caption, { color: colors.textSecondary }]}>
            {formatDate(item.return_date)}
          </Text>
        </View>

        <View style={[styles.badge, { backgroundColor: badge.background }]}>
          <Text style={[styles.badgeText, { color: badge.text }]}>
            {capitalize(item.status)}
          </Text>
        </View>

        <ChevronRight size={18} color={colors.textSecondary} />
      </View>

      <View style={[styles.divider, { backgroundColor: colors.border }]} />

      <View style={styles.cardBottom}>
        <View style={styles.flexShrink}>
          <Text
            style={[styles.customer, { color: colors.text }]}
            numberOfLines={1}
          >
            {customer}
          </Text>
          <Text
            style={[styles.caption, { color: colors.textSecondary }]}
            numberOfLines={1}
          >
            Sale {item.original_sale?.sale_number || "-"},{" "}
            {typeLabel.toLowerCase()}
          </Text>
        </View>

        <Text style={[styles.amount, { color: colors.primary }]}>
          {formatMoney(item.return_total)}
        </Text>
      </View>
    </Pressable>
  );
});

/* -------------------------------------------------------------------------- */
/*  Screen                                                                     */
/* -------------------------------------------------------------------------- */

export default function SaleReturnsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [returns, setReturns] = useState<SaleReturn[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [showScrollTop, setShowScrollTop] = useState(false);

  const listRef = useRef<FlatList<SaleReturn>>(null);

  const loadReturns = useCallback(async () => {
    try {
      setError("");

      const token = await SecureStore.getItemAsync("accessToken");

      if (!token) {
        throw new Error("Please log in again.");
      }

      const response = await fetch(`${API_URL}/sales/returns`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "x-client-type": "mobile",
        },
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load sale returns.");
      }

      // Support either an array or a paginated response.
      const returnedData =
        result.data?.returns ?? result.data?.items ?? result.data;

      setReturns(Array.isArray(returnedData) ? returnedData : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadReturns();
    }, [loadReturns]),
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadReturns();
  }, [loadReturns]);

  const filteredReturns = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return returns;

    return returns.filter(
      (item) =>
        item.return_number?.toLowerCase().includes(query) ||
        item.original_sale?.sale_number?.toLowerCase().includes(query) ||
        item.customer?.name?.toLowerCase().includes(query) ||
        item.status?.toLowerCase().includes(query),
    );
  }, [returns, search]);

  const totalReturned = useMemo(
    () =>
      filteredReturns.reduce((sum, r) => sum + Number(r.return_total || 0), 0),
    [filteredReturns],
  );

  const isSearching = search.trim().length > 0;

  const renderItem = useCallback(
    ({ item }: { item: SaleReturn }) => (
      <ReturnCard item={item} colors={colors} styles={styles} />
    ),
    [colors, styles],
  );

  const keyExtractor = useCallback((item: SaleReturn) => String(item.id), []);

  const listHeader = (
    <View>
      <View style={[styles.statsCard, { backgroundColor: colors.primary }]}>
        <Text style={styles.statsLabel}>
          {isSearching ? "Returned in results" : "Total returned"}
        </Text>
        <Text
          style={styles.statsValue}
          numberOfLines={1}
          adjustsFontSizeToFit
          accessibilityLabel={`Total returned ${formatMoney(totalReturned)}`}
        >
          {formatMoney(totalReturned)}
        </Text>
        <View style={styles.statsDivider} />
        <Text style={styles.statsSmall}>
          {filteredReturns.length}{" "}
          {filteredReturns.length === 1 ? "return" : "returns"}
        </Text>
      </View>

      <View style={styles.listHeading}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {isSearching ? "Results" : "All returns"}
        </Text>
      </View>
    </View>
  );

  const listEmpty = (
    <View
      style={[
        styles.emptyContainer,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View
        style={[styles.stateIcon, { backgroundColor: colors.iconBackground }]}
      >
        <RotateCcw size={26} color={colors.primary} />
      </View>
      <Text style={[styles.emptyTitle, { color: colors.text }]}>
        {isSearching ? "No returns match your search" : "No returns yet"}
      </Text>
      <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
        {isSearching
          ? "Try a return number, sale number, customer or status."
          : "Returns you process from a sale will appear here."}
      </Text>
    </View>
  );

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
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
            Sale returns
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Review returned items
          </Text>
        </View>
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
          value={search}
          onChangeText={setSearch}
          placeholder="Search return, sale or customer"
          placeholderTextColor={colors.textSecondary}
          style={[styles.searchInput, { color: colors.text }]}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="never"
          accessibilityLabel="Search returns"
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

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.caption, { color: colors.textSecondary }]}>
            Loading returns
          </Text>
        </View>
      ) : error ? (
        <View style={styles.center} accessibilityRole="alert">
          <View
            style={[styles.stateIcon, { backgroundColor: colors.dangerSoft }]}
          >
            <AlertCircle size={26} color={colors.danger} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            Couldn't load returns
          </Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            {error}
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.retryButton,
              { backgroundColor: colors.primary },
              pressed && styles.pressed,
            ]}
            onPress={() => {
              setLoading(true);
              loadReturns();
            }}
            accessibilityRole="button"
          >
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={filteredReturns}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={listEmpty}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.listContent}
          onScroll={(e) =>
            setShowScrollTop(e.nativeEvent.contentOffset.y > 300)
          }
          scrollEventThrottle={32}
          initialNumToRender={8}
          windowSize={9}
          removeClippedSubviews={Platform.OS === "android"}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        />
      )}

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
    flexShrink: { flex: 1, minWidth: 0 },
    pressed: { opacity: 0.8, transform: [{ scale: 0.985 }] },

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

    listContent: {
      paddingHorizontal: H_PAD,
      paddingTop: 14,
      paddingBottom: 40,
      flexGrow: 1,
    },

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
    statsSmall: { color: colors.onHeader, fontSize: 12 },

    listHeading: { marginBottom: 12 },
    sectionTitle: { fontSize: 17, fontWeight: "700", letterSpacing: -0.2 },

    card: {
      borderRadius: 14,
      padding: 14,
      borderWidth: StyleSheet.hairlineWidth * 2,
      marginBottom: 12,
      overflow: Platform.OS === "android" ? "hidden" : "visible",
      ...elevation,
    },
    cardTop: { flexDirection: "row", alignItems: "center", gap: 10 },
    returnIcon: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
    },
    returnNumber: { fontSize: 15, fontWeight: "700", letterSpacing: -0.1 },
    caption: { fontSize: 12, marginTop: 3 },
    badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
    badgeText: { fontSize: 11, fontWeight: "600" },
    divider: { height: StyleSheet.hairlineWidth * 2, marginVertical: 12 },
    cardBottom: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    customer: { fontSize: 14, fontWeight: "600" },
    amount: {
      fontSize: 16,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },

    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 28,
      paddingBottom: 60,
      gap: 8,
    },
    emptyContainer: {
      alignItems: "center",
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth * 2,
      paddingVertical: 32,
      paddingHorizontal: 24,
    },
    stateIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyTitle: {
      fontSize: 16,
      fontWeight: "700",
      marginTop: 8,
      textAlign: "center",
    },
    emptyText: {
      fontSize: 13,
      lineHeight: 19,
      textAlign: "center",
      maxWidth: 290,
    },
    retryButton: {
      marginTop: 12,
      minHeight: 44,
      paddingHorizontal: 22,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    retryText: { color: colors.onPrimary, fontSize: 14, fontWeight: "600" },
  });
}
