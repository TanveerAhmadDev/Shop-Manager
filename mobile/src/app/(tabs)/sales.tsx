import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  ChevronRight,
  Search,
  ShoppingCart,
  User,
  X,
} from "lucide-react-native";
import {
  ComponentRef,
  memo,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";

import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import ScrollToTopButton from "@/components/ScrollToTopButton";
import { db } from "@/database/database";
import { useTheme } from "@/theme/ThemeContext";

/* -------------------------------------------------------------------------- */
/*  Types                                                                      */
/* -------------------------------------------------------------------------- */

type Sale = {
  id: string;
  sale_number: string;
  sale_date: string;
  returned_sale_amount_paisa: number;
  returned_discount_paisa: number;
  return_status: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  total_amount_paisa: number;
  paid_amount_paisa: number;
  remaining_balance_paisa: number;
  status: string | null;
  sync_status: string;
};

type PaymentState = "paid" | "partial" | "unpaid";
type Filter = "all" | PaymentState | "refunded";
type ThemeColors = ReturnType<typeof useTheme>["colors"];
type Styles = ReturnType<typeof createStyles>;

const FILTERS: { label: string; value: Filter }[] = [
  { label: "All", value: "all" },
  { label: "Paid", value: "paid" },
  { label: "Partial", value: "partial" },
  { label: "Unpaid", value: "unpaid" },
  { label: "Refunded", value: "refunded" },
];

const PAYMENT_LABEL: Record<PaymentState, string> = {
  paid: "Paid",
  partial: "Partial",
  unpaid: "Unpaid",
};

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

/** Whole rupees when there are no paisa, otherwise two decimals. */
function formatAmount(paisa: number) {
  const rupees = Number(paisa || 0) / 100;
  const hasFraction = Math.round(rupees * 100) % 100 !== 0;

  return `Rs. ${rupees.toLocaleString("en-PK", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(date: string) {
  if (!date) return "-";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;

  return parsed.toLocaleDateString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatPickerDate(date: Date | null): string {
  if (!date) return "";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getPaymentState(sale: Sale): PaymentState {
  if (Number(sale.remaining_balance_paisa) <= 0) return "paid";
  if (Number(sale.paid_amount_paisa) > 0) return "partial";
  return "unpaid";
}

function hasCompletedReturn(sale: Sale): boolean {
  return (
    Number(sale.returned_sale_amount_paisa || 0) > 0 ||
    sale.return_status === "fully_returned" ||
    sale.return_status === "partially_returned"
  );
}

function getReturnStatusLabel(sale: Sale): string | null {
  if (!hasCompletedReturn(sale)) return null;
  return sale.return_status === "fully_returned"
    ? "Fully returned"
    : "Partially returned";
}

function getPaymentColor(state: PaymentState, colors: ThemeColors) {
  switch (state) {
    case "paid":
      return { background: colors.successSoft, text: colors.success };
    case "partial":
      return { background: colors.warningSoft, text: colors.warning };
    default:
      return { background: colors.dangerSoft, text: colors.danger };
  }
}

/** Native-feeling elevation: soft shadow on iOS, elevation on Android. */
const cardElevation = Platform.select({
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
/*  Sale card (memoised so list scrolling stays smooth)                        */
/* -------------------------------------------------------------------------- */

const SaleCard = memo(function SaleCard({
  item,
  colors,
  styles,
}: {
  item: Sale;
  colors: ThemeColors;
  styles: Styles;
}) {
  const state = getPaymentState(item);
  const badge = getPaymentColor(state, colors);
  const due = Number(item.remaining_balance_paisa) > 0;
  const notSynced = !!item.sync_status && item.sync_status !== "synced";
  const returnLabel = getReturnStatusLabel(item);
  const fullyReturned = item.return_status === "fully_returned";

  const total = Number(item.total_amount_paisa || 0);
  const paid = Number(item.paid_amount_paisa || 0);
  const ratio = total > 0 ? Math.min(1, Math.max(0, paid / total)) : 0;
  const barColor = getPaymentColor(state, colors).text;

  const name = item.customer_name?.trim();
  const initial = name ? name.charAt(0).toUpperCase() : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Sale ${item.sale_number}, ${PAYMENT_LABEL[state]}, total ${formatAmount(total)}`}
      accessibilityHint="Opens sale details"
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && Platform.OS === "ios" && styles.pressed,
      ]}
      onPress={() =>
        router.push({
          pathname: "/sales/[id]",
          params: { id: item.id },
        } as any)
      }
    >
      {/* Row 1: number + date, payment badge */}
      <View style={styles.cardTop}>
        <View style={styles.flexShrink}>
          <Text
            style={[styles.saleNumber, { color: colors.primary }]}
            numberOfLines={1}
          >
            {item.sale_number}
          </Text>
          <Text
            style={[styles.caption, { color: colors.textSecondary }]}
            numberOfLines={1}
          >
            {formatDate(item.sale_date)}
            {notSynced ? "  •  Waiting to sync" : ""}
          </Text>
        </View>

        <View style={styles.row}>
          <View style={[styles.badge, { backgroundColor: badge.background }]}>
            <Text style={[styles.badgeText, { color: badge.text }]}>
              {PAYMENT_LABEL[state]}
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textSecondary} />
        </View>
      </View>

      {/* Row 2: customer */}
      <View style={styles.customerRow}>
        <View
          style={[styles.avatar, { backgroundColor: colors.iconBackground }]}
        >
          {initial ? (
            <Text style={[styles.avatarText, { color: colors.primary }]}>
              {initial}
            </Text>
          ) : (
            <User size={16} color={colors.primary} />
          )}
        </View>

        <View style={styles.flexShrink}>
          <Text
            style={[styles.customerName, { color: colors.text }]}
            numberOfLines={1}
          >
            {name || "Walk-in customer"}
          </Text>
          {item.customer_phone ? (
            <Text
              style={[styles.caption, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {item.customer_phone}
            </Text>
          ) : null}
        </View>

        {returnLabel ? (
          <View
            style={[
              styles.badge,
              {
                backgroundColor: fullyReturned
                  ? colors.successSoft
                  : colors.warningSoft,
              },
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                { color: fullyReturned ? colors.success : colors.warning },
              ]}
              numberOfLines={1}
            >
              {returnLabel}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Payment progress */}
      <View
        style={[styles.progressTrack, { backgroundColor: colors.border }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {/* <View
          style={[
            styles.progressFill,
            { width: `${ratio * 100}%`, backgroundColor: barColor },
          ]}
        /> */}
      </View>

      {/* Amounts */}
      <View style={styles.amountRow}>
        <View style={styles.amountColumn}>
          <Text style={[styles.amountLabel, { color: colors.textSecondary }]}>
            Total
          </Text>
          <Text
            style={[styles.amountValue, { color: colors.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatAmount(total)}
          </Text>
        </View>

        <View style={styles.amountColumn}>
          <Text style={[styles.amountLabel, { color: colors.textSecondary }]}>
            Paid
          </Text>
          <Text
            style={[styles.amountValue, { color: colors.success }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatAmount(paid)}
          </Text>
        </View>

        <View style={[styles.amountColumn, styles.alignEnd]}>
          <Text style={[styles.amountLabel, { color: colors.textSecondary }]}>
            Due
          </Text>
          <Text
            style={[
              styles.amountValue,
              { color: due ? colors.danger : colors.textSecondary },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatAmount(due ? Number(item.remaining_balance_paisa) : 0)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
});

/* -------------------------------------------------------------------------- */
/*  Screen                                                                     */
/* -------------------------------------------------------------------------- */

export default function SalesScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [sales, setSales] = useState<Sale[]>([]);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<Filter>("all");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [fromDate, setFromDate] = useState<Date | null>(null);
  const [toDate, setToDate] = useState<Date | null>(null);
  const [pickerTarget, setPickerTarget] = useState<"from" | "to" | null>(null);
  const [iosDraft, setIosDraft] = useState<Date>(new Date());

  const listRef = useRef<ComponentRef<typeof FlatList<Sale>>>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  /* ----------------------------- Data loading ----------------------------- */

  const loadSales = useCallback(() => {
    try {
      setError("");
      const result = db.getAllSync<Sale>(`
        SELECT
          id, sale_number, sale_date, customer_name, customer_phone,
          total_amount_paisa, paid_amount_paisa, remaining_balance_paisa,
          returned_sale_amount_paisa, returned_discount_paisa,
          return_status, status, sync_status
        FROM sales
        ORDER BY sale_date DESC, created_at DESC
      `);
      setSales(result);
    } catch (err) {
      console.error("Load sales error:", err);
      setError("Couldn't load sales. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSales();
    }, [loadSales]),
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadSales();
    // Keep the spinner visible long enough to register as feedback.
    setTimeout(() => setRefreshing(false), 400);
  }, [loadSales]);

  /* ------------------------------ Filtering ------------------------------- */

  // Search + date range (payment status excluded so chip counts stay accurate).
  const baseFilteredSales = useMemo(() => {
    const query = search.toLowerCase().trim();
    const fromKey = fromDate ? getDateKey(fromDate) : null;
    const toKey = toDate ? getDateKey(toDate) : null;

    return sales.filter((sale) => {
      if (
        query &&
        !(
          sale.sale_number?.toLowerCase().includes(query) ||
          sale.customer_name?.toLowerCase().includes(query) ||
          sale.customer_phone?.toLowerCase().includes(query)
        )
      ) {
        return false;
      }

      const saleDate = sale.sale_date?.slice(0, 10);
      if (fromKey && saleDate < fromKey) return false;
      if (toKey && saleDate > toKey) return false;

      return true;
    });
  }, [sales, search, fromDate, toDate]);

  const filteredSales = useMemo(() => {
    if (activeFilter === "all") return baseFilteredSales;
    if (activeFilter === "refunded") {
      return baseFilteredSales.filter(hasCompletedReturn);
    }
    return baseFilteredSales.filter(
      (sale) => getPaymentState(sale) === activeFilter,
    );
  }, [baseFilteredSales, activeFilter]);

  const summary = useMemo(() => {
    const counts: Record<Filter, number> = {
      all: baseFilteredSales.length,
      paid: 0,
      partial: 0,
      unpaid: 0,
      refunded: 0,
    };

    for (const sale of baseFilteredSales) {
      counts[getPaymentState(sale)] += 1;
      if (hasCompletedReturn(sale)) counts.refunded += 1;
    }

    let total = 0;
    let received = 0;
    let pending = 0;
    let refunded = 0;

    for (const sale of filteredSales) {
      const originalTotal = Number(sale.total_amount_paisa || 0);
      const returnedAmount = Number(sale.returned_sale_amount_paisa || 0);
      const returnedDiscount = Number(sale.returned_discount_paisa || 0);
      const netReturned = Math.max(0, returnedAmount - returnedDiscount);

      total += Math.max(0, originalTotal - netReturned);
      received += Number(sale.paid_amount_paisa || 0);
      pending += Math.max(Number(sale.remaining_balance_paisa || 0), 0);
      refunded += netReturned;
    }

    return { counts, total, received, pending, refunded };
  }, [baseFilteredSales, filteredSales]);

  const isFiltering =
    search.trim().length > 0 ||
    activeFilter !== "all" ||
    fromDate !== null ||
    toDate !== null;

  const clearFilters = useCallback(() => {
    setSearch("");
    setActiveFilter("all");
    setFromDate(null);
    setToDate(null);
  }, []);

  /* ----------------------------- Date picking ----------------------------- */

  const applyDate = (target: "from" | "to", date: Date | null) => {
    if (target === "from") setFromDate(date);
    else setToDate(date);
  };

  const openPicker = (target: "from" | "to") => {
    const current = target === "from" ? fromDate : toDate;
    setIosDraft(current ?? new Date());
    setPickerTarget(target);
  };

  // Android shows a native dialog and reports "set" or "dismissed".
  const handleAndroidChange = (event: DateTimePickerEvent, selected?: Date) => {
    const target = pickerTarget;
    setPickerTarget(null);
    if (target && event.type === "set" && selected) {
      applyDate(target, selected);
    }
  };

  const confirmIosDate = () => {
    if (pickerTarget) applyDate(pickerTarget, iosDraft);
    setPickerTarget(null);
  };

  const pickerMin = pickerTarget === "to" ? (fromDate ?? undefined) : undefined;
  const pickerMax = pickerTarget === "from" ? (toDate ?? undefined) : undefined;

  /* -------------------------------- Render -------------------------------- */

  const renderSale = useCallback(
    ({ item }: { item: Sale }) => (
      <SaleCard item={item} colors={colors} styles={styles} />
    ),
    [colors, styles],
  );

  const keyExtractor = useCallback((item: Sale) => item.id, []);

  const listHeader = (
    <View>
      {error ? (
        <View style={styles.errorBox} accessibilityRole="alert">
          <AlertCircle size={18} color={colors.danger} />
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={loadSales} hitSlop={12}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Summary */}
      <View
        style={[
          styles.statsCard,
          {
            backgroundColor: colors.primary,
            // backgroundColor: "red",
          },
        ]}
      >
        <Text style={styles.statsLabel}>
          {isFiltering ? "Filtered sales" : "Total sales"}
        </Text>
        <Text
          style={styles.statsValue}
          numberOfLines={1}
          adjustsFontSizeToFit
          accessibilityLabel={`Total sales ${formatAmount(summary.total)}`}
        >
          {formatAmount(summary.total)}
        </Text>

        <View style={styles.statsDivider} />

        <View style={styles.statsBottom}>
          <StatColumn
            styles={styles}
            label="Received"
            value={formatAmount(summary.received)}
            dot="#4ADE80"
          />
          <StatColumn
            styles={styles}
            label="Pending"
            value={formatAmount(summary.pending)}
            dot="#FBBF24"
          />
          <StatColumn
            styles={styles}
            label="Refunded"
            value={formatAmount(summary.refunded)}
            dot="#FCA5A5"
          />
        </View>
      </View>

      {/* Date range */}
      <View style={styles.dateRow}>
        <DatePill
          styles={styles}
          colors={colors}
          placeholder="From date"
          value={fromDate}
          onPress={() => openPicker("from")}
          onClear={() => setFromDate(null)}
        />
        <ArrowRight size={16} color={colors.textSecondary} />
        <DatePill
          styles={styles}
          colors={colors}
          placeholder="To date"
          value={toDate}
          onPress={() => openPicker("to")}
          onClear={() => setToDate(null)}
        />
      </View>

      {/* Results heading */}
      <View style={styles.historyHeader}>
        <View style={styles.row}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {isFiltering ? "Results" : "Sales history"}
          </Text>
          <Text style={[styles.count, { color: colors.textSecondary }]}>
            {filteredSales.length}{" "}
            {filteredSales.length === 1 ? "sale" : "sales"}
          </Text>
        </View>

        {isFiltering ? (
          <Pressable
            onPress={clearFilters}
            hitSlop={10}
            style={styles.clearButton}
            accessibilityRole="button"
            accessibilityLabel="Clear all filters"
          >
            <X size={14} color={colors.primary} />
            <Text style={[styles.clearText, { color: colors.primary }]}>
              Clear filters
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  const listEmpty = loading ? (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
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
        <ShoppingCart size={26} color={colors.primary} />
      </View>

      <Text style={[styles.emptyTitle, { color: colors.text }]}>
        {isFiltering ? "No sales match these filters" : "No sales yet"}
      </Text>

      <Text style={[styles.emptyDescription, { color: colors.textSecondary }]}>
        {isFiltering
          ? "Try a different search, status or date range."
          : "Sales you record will show up here."}
      </Text>

      <Pressable
        onPress={isFiltering ? clearFilters : () => router.push("/sales/new")}
        style={({ pressed }) => [
          styles.emptyButton,
          { backgroundColor: colors.primary },
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
      >
        <Text style={styles.emptyButtonText}>
          {isFiltering ? "Clear filters" : "Create first sale"}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView
      edges={["top"]}
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
        },
      ]}
    >
      {/* Fixed top area: title, search, status chips */}
      <View style={[styles.header]}>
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
            Sales
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Your shop sales and bills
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
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Search sale number, name or phone"
          placeholderTextColor={colors.textSecondary}
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="never"
          accessibilityLabel="Search sales"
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

      <View style={[styles.chipsWrap]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          keyboardShouldPersistTaps="handled"
        >
          {FILTERS.map((filter) => {
            const selected = activeFilter === filter.value;
            return (
              <Pressable
                key={filter.value}
                onPress={() => setActiveFilter(filter.value)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={`${filter.label}, ${summary.counts[filter.value]} sales`}
                style={[
                  styles.chip,
                  selected
                    ? {
                        backgroundColor: colors.primary,
                        borderColor: colors.primary,
                      }
                    : {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                      },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: selected ? colors.onPrimary : colors.text },
                  ]}
                >
                  {filter.label}
                </Text>
                <Text
                  style={[
                    styles.chipCount,
                    {
                      color: selected ? colors.onPrimary : colors.textSecondary,
                    },
                  ]}
                >
                  {summary.counts[filter.value]}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        ref={listRef}
        data={loading ? [] : filteredSales}
        renderItem={renderSale}
        keyExtractor={keyExtractor}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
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

      {Platform.OS === "android" && pickerTarget ? (
        <DateTimePicker
          value={(pickerTarget === "from" ? fromDate : toDate) ?? new Date()}
          mode="date"
          display="default"
          minimumDate={pickerMin}
          maximumDate={pickerMax}
          onChange={handleAndroidChange}
        />
      ) : null}

      {/* iOS: bottom sheet with spinner */}
      {Platform.OS === "ios" ? (
        <Modal
          visible={pickerTarget !== null}
          transparent
          animationType="slide"
          onRequestClose={() => setPickerTarget(null)}
        >
          <View style={styles.sheetOverlay}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setPickerTarget(null)}
              accessibilityLabel="Close date picker"
            />
            <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
              <View style={styles.sheetHeader}>
                <Pressable onPress={() => setPickerTarget(null)} hitSlop={10}>
                  <Text
                    style={[
                      styles.sheetAction,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Cancel
                  </Text>
                </Pressable>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>
                  {pickerTarget === "from" ? "From date" : "To date"}
                </Text>
                <Pressable onPress={confirmIosDate} hitSlop={10}>
                  <Text style={[styles.sheetAction, { color: colors.primary }]}>
                    Done
                  </Text>
                </Pressable>
              </View>

              <DateTimePicker
                value={iosDraft}
                mode="date"
                display="spinner"
                themeVariant={
                  colors.background === "#FFFFFF" ? "light" : "dark"
                }
                textColor={colors.text}
                minimumDate={pickerMin}
                maximumDate={pickerMax}
                onChange={(_, selected) => selected && setIosDraft(selected)}
                style={styles.iosPicker}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </SafeAreaView>
  );
}

/* -------------------------------------------------------------------------- */
/*  Small presentational pieces                                                */
/* -------------------------------------------------------------------------- */

function StatColumn({
  styles,
  label,
  value,
  dot,
}: {
  styles: Styles;
  label: string;
  value: string;
  dot: string;
}) {
  return (
    <View style={styles.statsColumn}>
      <View style={styles.statsLabelRow}>
        <View style={[styles.statsDot, { backgroundColor: dot }]} />
        <Text style={styles.statsSmallLabel}>{label}</Text>
      </View>
      <Text style={styles.statsSmall} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

function DatePill({
  styles,
  colors,
  placeholder,
  value,
  onPress,
  onClear,
}: {
  styles: Styles;
  colors: ThemeColors;
  placeholder: string;
  value: Date | null;
  onPress: () => void;
  onClear: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        value ? `${placeholder}: ${formatPickerDate(value)}` : placeholder
      }
      style={[
        styles.datePill,
        {
          backgroundColor: colors.inputBackground,
          borderColor: value ? colors.primary : colors.border,
        },
      ]}
    >
      <Calendar
        size={15}
        color={value ? colors.primary : colors.textSecondary}
      />
      <Text
        numberOfLines={1}
        style={[
          styles.datePillText,
          { color: value ? colors.text : colors.textSecondary },
        ]}
      >
        {value ? formatPickerDate(value) : placeholder}
      </Text>
      {value ? (
        <Pressable
          onPress={onClear}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={`Clear ${placeholder.toLowerCase()}`}
        >
          <X size={15} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </Pressable>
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
    alignEnd: { alignItems: "flex-end" },
    pressed: { opacity: 0.75, transform: [{ scale: 0.985 }] },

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
      width: 40,
      height: 40,
      borderRadius: 8,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },
    title: { fontSize: 24, fontWeight: "600" },
    subtitle: { fontSize: 13, marginTop: 1 },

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

    /* Status chips */
    chipsWrap: { marginTop: 12, marginBottom: 10, marginEnd: 1 },
    chips: { paddingHorizontal: H_PAD, gap: 8 },
    chip: {
      minHeight: 38,
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      paddingHorizontal: 14,
      borderRadius: 19,
      borderWidth: 1,
    },
    chipText: { fontSize: 13, fontWeight: "600" },
    chipCount: {
      fontSize: 12,
      fontWeight: "600",
      fontVariant: ["tabular-nums"],
      opacity: 0.85,
    },

    /* List */
    listContent: {
      paddingHorizontal: H_PAD,
      paddingTop: 14,
      paddingBottom: 40,
    },

    /* Summary card */
    statsCard: {
      borderRadius: 16,
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 14,
      marginBottom: 14,
      ...cardElevation,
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
    statsColumn: { flex: 1, minWidth: 0 },
    statsLabelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    statsDot: { width: 7, height: 7, borderRadius: 4 },
    statsSmallLabel: { color: colors.onHeader, fontSize: 11 },
    statsSmall: {
      color: colors.onPrimary,
      fontSize: 13,
      fontWeight: "600",
      marginTop: 4,
      fontVariant: ["tabular-nums"],
    },

    /* Date pills */
    dateRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 18,
    },
    datePill: {
      flex: 1,
      height: 44,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderRadius: 10,
    },
    datePillText: { flex: 1, fontSize: 13 },

    /* Results heading */
    historyHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
      minHeight: 28,
    },
    sectionTitle: { fontSize: 17, fontWeight: "700", letterSpacing: -0.2 },
    count: { fontSize: 13 },
    clearButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    clearText: { fontSize: 13, fontWeight: "600" },

    /* Sale card */
    card: {
      borderRadius: 14,
      padding: 14,
      borderWidth: StyleSheet.hairlineWidth * 2,
      marginBottom: 12,
      overflow: Platform.OS === "android" ? "hidden" : "visible",
      ...cardElevation,
    },
    cardTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    saleNumber: { fontSize: 16, fontWeight: "700", letterSpacing: -0.2 },
    caption: { fontSize: 12, marginTop: 2 },
    badge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 20,
      maxWidth: 130,
    },
    badgeText: { fontSize: 11, fontWeight: "600" },

    customerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginTop: 14,
    },
    avatar: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarText: { fontSize: 14, fontWeight: "700" },
    customerName: { fontSize: 15, fontWeight: "600" },

    progressTrack: {
      height: 2,
      borderRadius: 2,
      overflow: "hidden",
      marginTop: 14,
    },
    progressFill: { height: "100%", borderRadius: 2 },

    amountRow: { flexDirection: "row", gap: 10, marginTop: 12 },
    amountColumn: { flex: 1, minWidth: 0 },
    amountLabel: { fontSize: 11, marginBottom: 3 },
    amountValue: {
      fontSize: 14,
      fontWeight: "600",
      fontVariant: ["tabular-nums"],
    },

    /* Loading / error / empty */
    center: { paddingVertical: 60, alignItems: "center" },
    errorBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: colors.dangerSoft,
      borderRadius: 10,
      padding: 12,
      marginBottom: 14,
    },
    errorText: { flex: 1, color: colors.danger, fontSize: 13 },
    retryText: { color: colors.danger, fontSize: 13, fontWeight: "700" },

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
    emptyDescription: {
      fontSize: 13,
      textAlign: "center",
      lineHeight: 19,
      marginTop: 6,
    },
    emptyButton: {
      marginTop: 18,
      minHeight: 44,
      paddingHorizontal: 22,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyButtonText: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: "600",
    },

    /* iOS date sheet */
    sheetOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.4)",
      justifyContent: "flex-end",
    },
    sheet: {
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      paddingBottom: 28,
    },
    sheetHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingVertical: 16,
    },
    sheetTitle: { fontSize: 16, fontWeight: "700" },
    sheetAction: { fontSize: 16, fontWeight: "600" },
    iosPicker: { alignSelf: "center", width: "100%" },
  });
}
