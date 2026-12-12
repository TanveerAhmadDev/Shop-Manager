import {
  ArrowLeft,
  Boxes,
  Check,
  CheckCircle2,
  ChevronRight,
  Package,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import { useCallback, useRef, useState } from "react";

import {
  ActivityIndicator,
  FlatList,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  getInventoryCounts,
  getInventoryItems,
  InventoryItem,
  InventoryStatus,
} from "@/database/inventory-database";

import { useTheme } from "@/theme/ThemeContext";
import { Animated } from "react-native";

const filters: { label: string; value: InventoryStatus }[] = [
  { label: "All", value: "all" },
  { label: "In Stock", value: "in_stock" },
  { label: "Sold", value: "sold" },
  { label: "Damaged", value: "damaged" },
  { label: "Returned", value: "returned" },
  { label: "Cancelled", value: "cancelled" },
];

type Counts = ReturnType<typeof getInventoryCounts>;
type ThemeColors = ReturnType<typeof useTheme>["colors"];

const EMPTY_COUNTS = {
  all: 0,
  in_stock: 0,
  sold: 0,
  damaged: 0,
  returned: 0,
  cancelled: 0,
} as Counts;

function formatPrice(paisa: number) {
  return `Rs. ${(paisa / 100).toLocaleString("en-PK")}`;
}

function formatStatus(status: string) {
  return status
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getStatusColor(status: string, colors: ThemeColors) {
  switch (status) {
    case "in_stock":
      return { background: colors.successSoft, text: colors.success };
    case "sold":
      return {
        background: colors.surfaceSecondary,
        text: colors.textSecondary,
      };
    case "damaged":
      return { background: colors.dangerSoft, text: colors.danger };
    case "returned":
      return { background: colors.warningSoft, text: colors.warning };
    default:
      return {
        background: colors.surfaceSecondary,
        text: colors.textSecondary,
      };
  }
}

export default function InventoryScreen() {
  const { colors } = useTheme();
  const styles = createStyles(colors);

  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<InventoryStatus>("all");

  // Controls the filter popup.
  const [showFilterModal, setShowFilterModal] = useState(false);

  // Temporary selection. The active filter changes only after pressing Done.
  const [draftFilter, setDraftFilter] = useState<InventoryStatus>("all");

  // Controls the bottom sheet's vertical movement.
  const sheetTranslateY = useRef(new Animated.Value(0)).current;

  // Handles dragging the sheet downward.
  const sheetPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,

      onMoveShouldSetPanResponder: (_, gesture) =>
        gesture.dy > 5 && Math.abs(gesture.dy) > Math.abs(gesture.dx),

      onPanResponderMove: (_, gesture) => {
        sheetTranslateY.setValue(Math.max(0, gesture.dy));
      },

      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 120 || gesture.vy > 0.9) {
          Animated.timing(sheetTranslateY, {
            toValue: 1000,
            duration: 220,
            useNativeDriver: true,
          }).start(() => {
            setShowFilterModal(false);
            sheetTranslateY.setValue(0);
          });
        } else {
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

  const [items, setItems] = useState<InventoryItem[]>([]);
  const [counts, setCounts] = useState<Counts>(EMPTY_COUNTS);

  // Only true for the very first load, so typing never flashes a spinner
  const [loading, setLoading] = useState(true);

  const loadInventory = useCallback(() => {
    try {
      setItems(getInventoryItems(search, activeFilter));
      setCounts(getInventoryCounts());
    } catch (error) {
      console.error("Inventory loading error:", error);
    } finally {
      setLoading(false);
    }
  }, [search, activeFilter]);

  // Runs on focus AND whenever the search text or filter changes
  useFocusEffect(
    useCallback(() => {
      loadInventory();
    }, [loadInventory]),
  );

  const isFiltering = search.trim().length > 0 || activeFilter !== "all";

  function clearFilters() {
    setSearch("");
    setActiveFilter("all");
  }

  const renderItem = ({ item }: { item: InventoryItem }) => {
    const statusColor = getStatusColor(item.status, colors);
    const details = [item.brand, item.color].filter(Boolean).join(" · ");

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.product_name}, ${formatStatus(item.status)}`}
        style={({ pressed }) => [
          styles.itemCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
          pressed && styles.pressed,
        ]}
        onPress={() =>
          router.push({
            pathname: "/inventory/[id]",
            params: { id: item.id },
          })
        }
      >
        <View style={styles.itemTop}>
          <View
            style={[
              styles.productIcon,
              { backgroundColor: colors.iconBackground },
            ]}
          >
            <Package size={21} color={colors.primary} />
          </View>

          <View style={styles.productInfo}>
            <Text
              style={[styles.productName, { color: colors.text }]}
              numberOfLines={2}
            >
              {item.product_name}
            </Text>
            <Text
              style={[styles.modelNumber, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {item.model_number}
            </Text>
          </View>

          <ChevronRight size={18} color={colors.textSecondary} />
        </View>

        <View
          style={[styles.itemDivider, { backgroundColor: colors.border }]}
        />

        <View style={styles.itemBottom}>
          <View>
            <Text style={[styles.detailLabel, { color: colors.textSecondary }]}>
              Cost price
            </Text>
            <Text style={[styles.price, { color: colors.text }]}>
              {formatPrice(item.cost_price_paisa)}
            </Text>
          </View>

          <View style={styles.itemRight}>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: statusColor.background },
              ]}
            >
              <Text style={[styles.statusText, { color: statusColor.text }]}>
                {formatStatus(item.status)}
              </Text>
            </View>

            {details ? (
              <Text
                style={[styles.detailText, { color: colors.textSecondary }]}
                numberOfLines={1}
              >
                {details}
              </Text>
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  };

  const listHeader = (
    <View>
      {/* Summary */}
      <View style={[styles.statsCard, { backgroundColor: colors.primary }]}>
        <Text style={styles.statsLabel}>Total inventory</Text>
        <Text style={styles.statsValue}>{counts.all}</Text>

        <View style={styles.statsDivider} />

        <View style={styles.statsBottom}>
          <View style={styles.statsItem}>
            <CheckCircle2 size={16} color={colors.success} />
            <Text style={styles.statsSmall}>{counts.in_stock} in stock</Text>
          </View>

          <View style={styles.statsItem}>
            <Package size={16} color={colors.textTertiary} />
            <Text style={styles.statsSmall}>{counts.sold} sold</Text>
          </View>
        </View>
      </View>

      <View style={styles.listHeading}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {isFiltering ? "Results" : "Furniture items"}
        </Text>
        <Text style={[styles.itemCount, { color: colors.textSecondary }]}>
          {items.length} {items.length === 1 ? "item" : "items"}
        </Text>
      </View>
    </View>
  );

  const listEmpty = loading ? (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  ) : (
    <View style={[styles.emptyState, { backgroundColor: colors.surface }]}>
      <Package size={36} color={colors.textSecondary} />
      <Text style={[styles.emptyTitle, { color: colors.text }]}>
        {isFiltering ? "No matching items" : "No inventory items yet"}
      </Text>
      <Text style={[styles.emptyDescription, { color: colors.textSecondary }]}>
        {isFiltering
          ? "Try a different search or filter."
          : "Your furniture stock will appear here after you record a purchase."}
      </Text>

      {isFiltering ? (
        <Pressable
          onPress={clearFilters}
          style={[styles.emptyButton, { backgroundColor: colors.primary }]}
        >
          <Text style={styles.emptyButtonText}>Clear filters</Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={() => router.push("/purchases/new")}
          style={[styles.emptyButton, { backgroundColor: colors.primary }]}
        >
          <Text style={styles.emptyButtonText}>Add purchase</Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      {/* Fixed header: title, search and filters stay visible while scrolling */}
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
          <Text style={[styles.title, { color: colors.text }]}>Inventory</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Manage your furniture stock.
          </Text>
        </View>

        <View
          style={[
            styles.headerIcon,
            { backgroundColor: colors.iconBackground },
          ]}
        >
          <Boxes size={23} color={colors.primary} />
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
        <Search size={19} color={colors.textSecondary} />

        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Search model number or product"
          placeholderTextColor={colors.textSecondary}
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />

        {/* Vertical divider */}
        <View
          style={{
            width: 1,
            height: 24,
            backgroundColor: colors.border,
            marginHorizontal: 4,
          }}
        />

        {/* Filter button */}
        <Pressable
          style={{ padding: 5 }}
          onPress={() => {
            setDraftFilter(activeFilter);
            setShowFilterModal(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Open inventory filters"
        >
          <SlidersHorizontal size={19} color={colors.text} />
        </Pressable>

        {search.length > 0 && (
          <Pressable
            onPress={() => setSearch("")}
            hitSlop={10}
            accessibilityLabel="Clear search"
          >
            <X size={18} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>

      <FlatList
        data={loading ? [] : items}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.listContent}
      />

      {/* Inventory Filter Bottom Sheet */}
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
                  Inventory status
                </Text>

                <Text
                  style={[
                    styles.filterModalSubtitle,
                    { color: colors.textSecondary },
                  ]}
                >
                  Choose which items you want to see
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
                const count = counts[filter.value] ?? 0;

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
                          {filter.value === "all"
                            ? "All inventory"
                            : filter.label}
                        </Text>

                        <Text
                          style={[
                            styles.filterOptionSubtitle,
                            { color: colors.textSecondary },
                          ]}
                        >
                          {filter.value === "all"
                            ? "Show every inventory item"
                            : `Show ${filter.label.toLowerCase()} items`}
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
                        {count}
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
    /* ---- Inventory Filter Popup ---- */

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
    container: {
      flex: 1,
      paddingHorizontal: 18,
    },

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
    headerIcon: {
      width: 44,
      height: 44,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },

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
    filterScroll: { flexGrow: 0, flexShrink: 0, marginBottom: 18 },
    filterContent: { gap: 8, paddingRight: 10, alignItems: "center" },
    filterButton: {
      height: 36,
      paddingHorizontal: 15,
      borderRadius: 18,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    filterText: { fontSize: 12, lineHeight: 16, fontWeight: "600" },
    activeFilterText: { color: colors.onPrimary },

    /* ---- Summary ---- */
    listContent: { paddingBottom: 30 },
    statsCard: { borderRadius: 10, padding: 18, marginBottom: 20 },
    statsLabel: { color: colors.onHeader, fontSize: 13 },
    statsValue: {
      color: colors.onPrimary,
      fontSize: 32,
      fontWeight: "600",
      marginTop: 4,
    },
    statsDivider: {
      height: 1,
      backgroundColor: "#FFFFFF33",
      marginVertical: 14,
    },
    statsBottom: { flexDirection: "row", gap: 22 },
    statsItem: { flexDirection: "row", alignItems: "center", gap: 7 },
    statsSmall: { color: colors.onPrimary, fontSize: 12, fontWeight: "500" },

    listHeading: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 12,
    },
    sectionTitle: { fontSize: 16, fontWeight: "600" },
    itemCount: { fontSize: 12 },

    /* ---- Item card ---- */
    itemCard: {
      borderRadius: 10,
      padding: 15,
      borderWidth: 1,
      marginBottom: 12,
    },
    pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
    itemTop: { flexDirection: "row", alignItems: "center", gap: 12 },
    productIcon: {
      width: 44,
      height: 44,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    productInfo: { flex: 1 },
    productName: { fontSize: 14, fontWeight: "600" },
    modelNumber: { fontSize: 12, marginTop: 3 },
    itemDivider: { height: 1, marginVertical: 13 },
    itemBottom: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 12,
    },
    detailLabel: { fontSize: 11 },
    price: { fontSize: 15, fontWeight: "600", marginTop: 3 },
    itemRight: { alignItems: "flex-end", flexShrink: 1, gap: 6 },
    statusBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 20,
    },
    statusText: { fontSize: 11, fontWeight: "600" },
    detailText: { fontSize: 11 },

    /* ---- Loading / empty ---- */
    center: { paddingVertical: 50, alignItems: "center" },
    emptyState: {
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
