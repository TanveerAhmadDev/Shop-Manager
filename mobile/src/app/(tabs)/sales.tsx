import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronRight,
  ChevronDown,
  Plus,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  X,
  LinkHorizontal,
} from "lucide-react-native";
import { useCallback, useMemo, useRef, useState } from "react";

import {
  ActivityIndicator,
  Animated,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import DateTimePicker from "@react-native-community/datetimepicker";

import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { db } from "@/database/database";
import { useTheme } from "@/theme/ThemeContext";
import { formatRupees } from ".";

type Sale = {
  id: string;
  sale_number: string;
  sale_date: string;
  customer_name: string | null;
  customer_phone: string | null;
  total_amount_paisa: number;
  paid_amount_paisa: number;
  remaining_balance_paisa: number;
  status: string | null;
  sync_status: string;
};

type PaymentState = "paid" | "partial" | "unpaid";
type Filter = "all" | PaymentState;
type ThemeColors = ReturnType<typeof useTheme>["colors"];

const filters: { label: string; value: Filter }[] = [
  { label: "Filter", value: "all" },
  { label: "Paid", value: "paid" },
  { label: "Partial", value: "partial" },
  { label: "Unpaid", value: "unpaid" },
];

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

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return date;
  }

  return parsedDate.toLocaleDateString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getPaymentState(sale: Sale): PaymentState {
  if (Number(sale.remaining_balance_paisa) <= 0) return "paid";
  if (Number(sale.paid_amount_paisa) > 0) return "partial";
  return "unpaid";
}

const PAYMENT_LABEL: Record<PaymentState, string> = {
  paid: "Paid",
  partial: "Partial",
  unpaid: "Unpaid",
};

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

export default function SalesScreen() {
  const { colors } = useTheme();
  const styles = createStyles(colors);

  const [sales, setSales] = useState<Sale[]>([]);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<Filter>("all");

  const [loading, setLoading] = useState(true); // first load only
  const [refreshing, setRefreshing] = useState(false); // pull to refresh
  const [error, setError] = useState("");

  const [fromDate, setFromDate] = useState<Date | null>(null);
  const [toDate, setToDate] = useState<Date | null>(null);

  const [showFromPicker, setShowFromPicker] = useState(false);
  const [showToPicker, setShowToPicker] = useState(false);

  const [showFilterModal, setShowFilterModal] = useState(false);
  const [draftFilter, setDraftFilter] = useState<Filter>("all");

  // Controls the bottom sheet's vertical movement.
  const sheetTranslateY = useRef(new Animated.Value(0)).current;

  // Handles dragging the sheet down.
  const sheetPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,

      onMoveShouldSetPanResponder: (_, gesture) =>
        gesture.dy > 5 && Math.abs(gesture.dy) > Math.abs(gesture.dx),

      onPanResponderMove: (_, gesture) => {
        // Only allow dragging down, never up.
        sheetTranslateY.setValue(Math.max(0, gesture.dy));
      },

      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 120 || gesture.vy > 0.9) {
          // Dragged far or fast enough: close the sheet.
          Animated.timing(sheetTranslateY, {
            toValue: 1000,
            duration: 220,
            useNativeDriver: true,
          }).start(() => {
            setShowFilterModal(false);
            sheetTranslateY.setValue(0);
          });
        } else {
          // Small drag: return the sheet to its original position.
          Animated.spring(sheetTranslateY, {
            toValue: 0,
            useNativeDriver: true,
            damping: 20,
            stiffness: 180,
          }).start();
        }
      },

      onPanResponderTerminate: () => {
        Animated.spring(sheetTranslateY, {
          toValue: 0,
          useNativeDriver: true,
        }).start();
      },
    }),
  ).current;

  const loadSales = useCallback(() => {
    try {
      setError("");

      const result = db.getAllSync<Sale>(`
        SELECT
          id,
          sale_number,
          sale_date,
          customer_name,
          customer_phone,
          total_amount_paisa,
          paid_amount_paisa,
          remaining_balance_paisa,
          status,
          sync_status
        FROM sales
        ORDER BY sale_date DESC, created_at DESC
      `);

      setSales(result);
    } catch (err) {
      console.error("Load sales error:", err);
      setError("Unable to load sales. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSales();
    }, [loadSales]),
  );

  function handleRefresh() {
    setRefreshing(true);
    loadSales();
    setRefreshing(false);
  }

  // Totals across ALL sales (not affected by search or filter)

  // Apply search and date filters first (payment status is excluded here).
  const baseFilteredSales = useMemo(() => {
    const query = search.toLowerCase().trim();

    return sales.filter((sale) => {
      // Search filter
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

      // Date range filter
      const saleDate = sale.sale_date?.slice(0, 10);

      if (fromDate && saleDate < getDateKey(fromDate)) {
        return false;
      }

      if (toDate && saleDate > getDateKey(toDate)) {
        return false;
      }

      return true;
    });
  }, [sales, search, fromDate, toDate]);

  // Apply payment status filter to the search/date results.
  const filteredSales = useMemo(() => {
    if (activeFilter === "all") return baseFilteredSales;

    return baseFilteredSales.filter(
      (sale) => getPaymentState(sale) === activeFilter,
    );
  }, [baseFilteredSales, activeFilter]);

  // Calculate financial totals using only the visible filtered sales.
  const summary = useMemo(() => {
    const counts: Record<Filter, number> = {
      all: baseFilteredSales.length,
      paid: 0,
      partial: 0,
      unpaid: 0,
    };

    let total = 0;
    let received = 0;
    let pending = 0;

    // Payment counts remain available for all status chips.
    for (const sale of baseFilteredSales) {
      counts[getPaymentState(sale)] += 1;
    }

    // Financial figures reflect the currently selected filters.
    for (const sale of filteredSales) {
      total += Number(sale.total_amount_paisa || 0);
      received += Number(sale.paid_amount_paisa || 0);
      pending += Math.max(Number(sale.remaining_balance_paisa || 0), 0);
    }

    return { counts, total, received, pending };
  }, [baseFilteredSales, filteredSales]);

  const isFiltering =
    search.trim().length > 0 ||
    activeFilter !== "all" ||
    fromDate !== null ||
    toDate !== null;

  function clearFilters() {
    setSearch("");
    setActiveFilter("all");
    setFromDate(null);
    setToDate(null);
  }

  const renderSale = ({ item }: { item: Sale }) => {
    const state = getPaymentState(item);
    const badge = getPaymentColor(state, colors);
    const due = Number(item.remaining_balance_paisa) > 0;
    const notSynced = !!item.sync_status && item.sync_status !== "synced";

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Sale ${item.sale_number}, ${PAYMENT_LABEL[state]}`}
        style={({ pressed }) => [
          styles.saleCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
          pressed && styles.pressed,
        ]}
        onPress={() =>
          router.push({
            pathname: "/sales/[id]",
            params: { id: item.id },
          } as any)
        }
      >
        {/* Sale number, date and payment status */}
        <View style={styles.saleTop}>
          <View style={styles.saleInfo}>
            <Text style={[styles.saleNumber, { color: colors.primary }]}>
              {item.sale_number}
            </Text>
            <Text style={[styles.date, { color: colors.textSecondary }]}>
              {formatDate(item.sale_date)}
              {notSynced ? "  ·  Not synced" : ""}
            </Text>
          </View>

          <View style={[styles.badge, { backgroundColor: badge.background }]}>
            <Text style={[styles.badgeText, { color: badge.text }]}>
              {PAYMENT_LABEL[state]}
            </Text>
          </View>

          <ChevronRight size={18} color={colors.textSecondary} />
        </View>

        {/* Customer */}
        <View style={styles.customerRow}>
          <Text
            style={[styles.customerName, { color: colors.text }]}
            numberOfLines={1}
          >
            {item.customer_name || "Walk-in Customer"}
          </Text>
          {item.customer_phone ? (
            <Text style={[styles.phone, { color: colors.textSecondary }]}>
              {item.customer_phone}
            </Text>
          ) : null}
        </View>

        <View
          style={[styles.saleDivider, { backgroundColor: colors.border }]}
        />

        {/* Amounts: always three columns so cards line up */}
        <View style={styles.amountRow}>
          <View style={styles.amountColumn}>
            <Text style={[styles.amountLabel, { color: colors.textSecondary }]}>
              Total
            </Text>
            <Text
              style={[styles.totalAmount, { color: colors.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatAmount(item.total_amount_paisa)}
            </Text>
          </View>

          <View style={styles.amountColumn}>
            <Text style={[styles.amountLabel, { color: colors.textSecondary }]}>
              Paid
            </Text>
            <Text
              style={[styles.amountValue, styles.paid]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatAmount(item.paid_amount_paisa)}
            </Text>
          </View>

          <View style={styles.amountColumn}>
            <Text style={[styles.amountLabel, { color: colors.textSecondary }]}>
              Due
            </Text>
            <Text
              style={[
                styles.amountValue,
                due ? styles.due : { color: colors.textSecondary },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatAmount(due ? item.remaining_balance_paisa : 0)}
            </Text>
          </View>
        </View>
      </Pressable>
    );
  };

  const listHeader = (
    <View>
      {error ? (
        <View style={styles.errorBox}>
          <AlertCircle size={18} color={colors.danger} />
          <Text style={styles.errorText}>{error}</Text>

          <Pressable onPress={loadSales} hitSlop={8}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      {/* History heading */}
      <View style={styles.historyHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {isFiltering ? "Results" : "Sales history"}
        </Text>

        <Text style={[styles.count, { color: colors.textSecondary }]}>
          {filteredSales.length} {filteredSales.length === 1 ? "sale" : "sales"}
        </Text>
      </View>
    </View>
  );

  const listEmpty = loading ? (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  ) : (
    <View style={[styles.emptyContainer, { backgroundColor: colors.surface }]}>
      <ShoppingCart size={36} color={colors.textSecondary} />

      <Text style={[styles.emptyTitle, { color: colors.text }]}>
        {isFiltering ? "No matching sales" : "No sales yet"}
      </Text>

      <Text style={[styles.emptyDescription, { color: colors.textSecondary }]}>
        {isFiltering
          ? "Try a different keyword or filter."
          : "Your recorded sales will appear here."}
      </Text>

      <Pressable
        onPress={isFiltering ? clearFilters : () => router.push("/sales/new")}
        style={[styles.emptyButton, { backgroundColor: colors.primary }]}
      >
        <Text style={styles.emptyButtonText}>
          {isFiltering ? "Clear filters" : "Create first sale"}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      {/* Fixed Sales Header */}
      <View>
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

          <View style={styles.headerText}>
            <Text style={[styles.title, { color: colors.text }]}>Sales</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Your shop sales and bills.
            </Text>
          </View>

          <Pressable
            onPress={() => router.push("/sales/new")}
            accessibilityRole="button"
            accessibilityLabel="Create new sale"
            style={({ pressed }) => [
              styles.addButton,
              { backgroundColor: colors.primary },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Plus size={18} color={colors.onPrimary} />
            <Text style={styles.addButtonText}>New sale</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Summary */}
        <View style={[styles.statsCard, { backgroundColor: colors.primary }]}>
          <Text style={styles.statsLabel}>
            Total sales amount ({filteredSales.length}{" "}
            {filteredSales.length === 1 ? "sale" : "sales"})
          </Text>

          <Text
            style={styles.statsValue}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatRupees(summary.total)}
          </Text>

          <View style={styles.statsDivider} />

          <View style={styles.statsBottom}>
            <View style={styles.statsColumn}>
              <Text style={styles.statsSmallLabel}>Received</Text>
              <Text style={[styles.statsSmall, { color: colors.success }]}>
                Rs. {formatRupees(summary.received)}
              </Text>
            </View>

            <View style={styles.statsColumn}>
              <Text style={styles.statsSmallLabel}>Pending</Text>
              <Text style={[styles.statsSmall, { color: colors.danger }]}>
                Rs. {formatRupees(summary.pending)}
              </Text>
            </View>
          </View>
        </View>
        {/* Search */}
        <View
          style={[
            styles.searchContainer,
            {
              backgroundColor: colors.inputBackground,
              borderColor: colors.border,
            },
          ]}
        >
          <Search size={19} color={colors.textSecondary} />

          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search sale number, name or phone"
            placeholderTextColor={colors.textSecondary}
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />

          <View
            style={{
              width: 1,
              height: 24,
              backgroundColor: colors.border,
              marginHorizontal: 10,
            }}
          />

          <Pressable
            style={{ marginLeft: "auto", padding: 5 }}
            onPress={() => {
              setDraftFilter(activeFilter);
              setShowFilterModal(true);
            }}
            accessibilityRole="button"
          >
            <SlidersHorizontal size={19} color={colors.text} />
          </Pressable>

          {search.length > 0 && (
            <Pressable onPress={() => setSearch("")} hitSlop={10}>
              <X size={18} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>

        {/* Date Filters */}
        <View>
          <View style={styles.dateFilterRow}>
            <View
              style={{
                flexDirection: "row",
                flex: 1,
                gap: 10,
                alignItems: "center",
              }}
            >
              <View style={styles.dateInputWrapper}>
                <Pressable
                  onPress={() => setShowFromPicker((prev) => !prev)}
                  style={[
                    styles.dateInput,
                    {
                      backgroundColor: colors.inputBackground,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      color: fromDate ? colors.text : colors.textSecondary,
                      fontSize: 13,
                    }}
                  >
                    {fromDate ? formatPickerDate(fromDate) : "From date"}
                  </Text>
                </Pressable>
              </View>

              <LinkHorizontal color={colors.textSecondary} />

              <View style={styles.dateInputWrapper}>
                <Pressable
                  onPress={() => setShowToPicker((prev) => !prev)}
                  style={[
                    styles.dateInput,
                    {
                      backgroundColor: colors.inputBackground,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      color: toDate ? colors.text : colors.textSecondary,
                      fontSize: 13,
                    }}
                  >
                    {toDate ? formatPickerDate(toDate) : "To date"}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>

          {showFromPicker && (
            <DateTimePicker
              value={fromDate ?? new Date()}
              mode="date"
              display={Platform.OS === "ios" ? "spinner" : "default"}
              maximumDate={toDate ?? undefined}
              onValueChange={(event, selectedDate) => {
                if (selectedDate) {
                  setFromDate(selectedDate);
                }
              }}
              onDismiss={() => setShowFromPicker(false)}
            />
          )}
          {showToPicker && (
            <DateTimePicker
              value={toDate ?? fromDate ?? new Date()}
              mode="date"
              display={Platform.OS === "ios" ? "spinner" : "default"}
              minimumDate={fromDate ?? undefined}
              onValueChange={(event, selectedDate) => {
                if (selectedDate) {
                  setToDate(selectedDate);
                }
              }}
              onDismiss={() => setShowToPicker(false)}
            />
          )}

          {isFiltering && (
            <Pressable onPress={clearFilters} style={styles.clearFiltersButton}>
              <X size={15} color={colors.primary} />
              <Text
                style={[styles.clearFiltersText, { color: colors.primary }]}
              >
                Clear filters
              </Text>
            </Pressable>
          )}
        </View>

        {/* Summary, History and Sales */}
        {listHeader}

        {filteredSales.length === 0
          ? listEmpty
          : filteredSales.map((sale) => (
              <View key={sale.id}>{renderSale({ item: sale })}</View>
            ))}
      </ScrollView>
      {/* Payment Filter Popup */}
      <Modal
        visible={showFilterModal}
        transparent
        animationType="fade"
        statusBarTranslucent
        onShow={() => sheetTranslateY.setValue(0)}
        onRequestClose={() => setShowFilterModal(false)}
      >
        <View style={styles.filterModalOverlay}>
          {/* Background - tap to close */}
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setShowFilterModal(false)}
          />

          {/* Animated Bottom Sheet */}
          <Animated.View
            style={[
              styles.filterModalContent,
              {
                backgroundColor: colors.surface,
                transform: [{ translateY: sheetTranslateY }],
              },
            ]}
          >
            {/* Draggable Handle */}
            <View
              {...sheetPanResponder.panHandlers}
              style={{ alignItems: "center", paddingVertical: 8 }}
            >
              <View style={styles.modalHandle} />
            </View>

            {/* Modal Header */}
            <View style={styles.filterModalHeader}>
              <View>
                <Text style={[styles.filterModalTitle, { color: colors.text }]}>
                  Payment status
                </Text>

                <Text
                  style={[
                    styles.filterModalSubtitle,
                    { color: colors.textSecondary },
                  ]}
                >
                  Choose which sales you want to see
                </Text>
              </View>

              <Pressable
                onPress={() => setShowFilterModal(false)}
                style={[
                  styles.modalCloseButton,
                  { backgroundColor: colors.iconBackground },
                ]}
                hitSlop={8}
              >
                <X size={19} color={colors.text} />
              </Pressable>
            </View>

            {/* Filter Options */}
            <View style={styles.filterOptions}>
              {filters.map((filter) => {
                const selected = draftFilter === filter.value;

                return (
                  <Pressable
                    key={filter.value}
                    onPress={() => setDraftFilter(filter.value)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={[
                      styles.filterOption,
                      selected && {
                        backgroundColor: colors.iconBackground,
                        borderColor: colors.primary,
                      },
                      !selected && { borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.filterOptionLeft}>
                      <View
                        style={[
                          styles.radioOuter,
                          {
                            borderColor: selected
                              ? colors.primary
                              : colors.border,
                          },
                        ]}
                      >
                        {selected && (
                          <View
                            style={[
                              styles.radioInner,
                              { backgroundColor: colors.primary },
                            ]}
                          />
                        )}
                      </View>

                      <View>
                        <Text
                          style={[
                            styles.filterOptionTitle,
                            { color: colors.text },
                          ]}
                        >
                          {filter.value === "all" ? "All sales" : filter.label}
                        </Text>

                        <Text
                          style={[
                            styles.filterOptionSubtitle,
                            { color: colors.textSecondary },
                          ]}
                        >
                          {filter.value === "all"
                            ? "Show every sale"
                            : `Show ${filter.label.toLowerCase()} sales`}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.filterOptionRight}>
                      <Text
                        style={[
                          styles.filterOptionCount,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {summary.counts[filter.value]}
                      </Text>

                      {selected && <Check size={18} color={colors.primary} />}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {/* Footer */}
            <View style={styles.filterModalFooter}>
              <Pressable
                onPress={() => setDraftFilter("all")}
                style={[
                  styles.resetFilterButton,
                  { borderColor: colors.border },
                ]}
              >
                <Text style={[styles.resetFilterText, { color: colors.text }]}>
                  Reset
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setActiveFilter(draftFilter);
                  setShowFilterModal(false);
                }}
                style={[
                  styles.doneFilterButton,
                  { backgroundColor: colors.primary },
                ]}
              >
                <Text style={styles.doneFilterText}>Done</Text>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    /* ---- Payment Filter Popup ---- */

    filterPopupButton: {
      height: 42,
      alignSelf: "flex-start",
      minWidth: 105,
      paddingHorizontal: 14,
      borderRadius: 22,
      borderWidth: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },

    filterPopupText: {
      fontSize: 13,
      fontWeight: "600",
    },

    filterActiveDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      position: "absolute",
      top: "-5",
      right: "-5",
    },

    filterModalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      justifyContent: "flex-end",
    },

    filterModalContent: {
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 28,
    },

    modalHandle: {
      width: 38,
      height: 4,
      borderRadius: 4,
      backgroundColor: colors.border,
      alignSelf: "center",
      marginBottom: 22,
    },

    filterModalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 22,
    },

    filterModalTitle: {
      fontSize: 19,
      fontWeight: "700",
    },

    filterModalSubtitle: {
      fontSize: 12,
      marginTop: 4,
    },

    modalCloseButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
    },

    filterOptions: {
      gap: 10,
    },

    filterOption: {
      minHeight: 68,
      borderWidth: 1,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },

    filterOptionLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },

    radioOuter: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 1.5,
      alignItems: "center",
      justifyContent: "center",
    },

    radioInner: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },

    filterOptionTitle: {
      fontSize: 14,
      fontWeight: "600",
    },

    filterOptionSubtitle: {
      fontSize: 11,
      marginTop: 4,
    },

    filterOptionRight: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },

    filterOptionCount: {
      fontSize: 13,
      fontWeight: "600",
    },

    filterModalFooter: {
      flexDirection: "row",
      gap: 10,
      marginTop: 24,
    },

    resetFilterButton: {
      flex: 1,
      height: 46,
      borderRadius: 10,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },

    resetFilterText: {
      fontSize: 14,
      fontWeight: "600",
    },

    doneFilterButton: {
      flex: 1,
      height: 46,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },

    doneFilterText: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: "600",
    },
    dateFilterRow: {
      flexDirection: "row",
      gap: 10,
      marginBottom: 12,
    },

    dateInputWrapper: {
      flex: 1,
    },

    dateLabel: {
      fontSize: 12,
      fontWeight: "500",
      marginBottom: 6,
    },

    dateInput: {
      height: 40,
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 10,
      justifyContent: "center",
      fontSize: 13,
    },

    clearFiltersButton: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-end",
      gap: 5,
      marginBottom: 12,
    },

    clearFiltersText: {
      fontSize: 12,
      fontWeight: "600",
    },
    container: { flex: 1, paddingHorizontal: 18 },

    /* ---- Header ---- */
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      marginTop: 12,
      marginBottom: 16,
    },
    backButton: {
      width: 40,
      height: 40,
      borderRadius: 8,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },
    headerText: { flex: 1 },
    title: { fontSize: 24, fontWeight: "600" },
    subtitle: { fontSize: 13, marginTop: 2 },
    addButton: {
      height: 42,
      paddingHorizontal: 14,
      borderRadius: 8,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    addButtonText: { color: colors.onPrimary, fontSize: 14, fontWeight: "600" },

    /* ---- Search + filters ---- */
    searchContainer: {
      height: 48,
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 14,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 12,
    },
    searchInput: { flex: 1, fontSize: 14 },

    /* ---- Summary ---- */
    listContent: { paddingBottom: 30 },
    statsCard: { borderRadius: 10, padding: 18, marginBottom: 20 },
    statsLabel: { color: colors.onHeader, fontSize: 13 },
    statsValue: {
      color: colors.onPrimary,
      fontSize: 30,
      fontWeight: "600",
      marginTop: 4,
    },
    statsDivider: {
      height: 1,
      backgroundColor: "#FFFFFF33",
      marginVertical: 14,
    },
    statsBottom: { flexDirection: "row", gap: 20 },
    statsColumn: { flex: 1 },
    statsSmallLabel: { color: colors.onHeader, fontSize: 11 },
    statsSmall: { fontSize: 14, fontWeight: "600", marginTop: 3 },

    historyHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    sectionTitle: { fontSize: 16, fontWeight: "600" },
    count: { fontSize: 12 },

    /* ---- Sale card ---- */
    saleCard: {
      borderRadius: 10,
      padding: 15,
      borderWidth: 1,
      marginBottom: 12,
    },
    pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
    saleTop: { flexDirection: "row", alignItems: "center", gap: 10 },
    saleInfo: { flex: 1 },
    saleNumber: { fontSize: 15, fontWeight: "600" },
    date: { fontSize: 12, marginTop: 3 },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
    badgeText: { fontSize: 11, fontWeight: "600" },

    customerRow: { marginTop: 12 },
    customerName: { fontSize: 14, fontWeight: "600" },
    phone: { fontSize: 12, marginTop: 2 },

    saleDivider: { height: 1, marginVertical: 13 },
    amountRow: { flexDirection: "row", gap: 10 },
    amountColumn: { flex: 1 },
    amountLabel: { fontSize: 11, marginBottom: 4 },
    totalAmount: { fontSize: 14, fontWeight: "600" },
    amountValue: { fontSize: 13, fontWeight: "600" },
    paid: { color: colors.success },
    due: { color: colors.danger },

    /* ---- Loading / error / empty ---- */
    center: { paddingVertical: 50, alignItems: "center" },
    errorBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: colors.dangerSoft,
      borderRadius: 8,
      padding: 12,
      marginBottom: 14,
    },
    errorText: { flex: 1, color: colors.danger, fontSize: 13 },
    retryText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
    emptyContainer: {
      alignItems: "center",
      borderRadius: 10,
      padding: 30,
      marginTop: 4,
    },
    emptyTitle: { fontSize: 15, fontWeight: "600", marginTop: 14 },
    emptyDescription: {
      fontSize: 12,
      textAlign: "center",
      lineHeight: 19,
      marginTop: 6,
    },
    emptyButton: {
      marginTop: 18,
      paddingHorizontal: 20,
      paddingVertical: 11,
      borderRadius: 8,
    },
    emptyButtonText: {
      color: colors.onPrimary,
      fontSize: 13,
      fontWeight: "600",
    },
  });
}
