import { router, useFocusEffect } from "expo-router";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Package,
  Plus,
  Search,
  ShoppingBag,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { getPurchases, PurchaseRecord } from "@/database/purchase-database";
import { useTheme } from "@/theme/ThemeContext";

function formatMoney(amount: number) {
  return `Rs. ${(amount / 100).toLocaleString("en-PK", {
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function PurchasesScreen() {
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const { colors } = useTheme();
  const styles = createStyles(colors);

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

  const totalSpending = purchases.reduce(
    (total, purchase) => total + purchase.total_amount_paisa,
    0,
  );

  const totalUnits = purchases.reduce(
    (total, item) => total + item.total_quantity,
    0,
  );

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={purchases}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View>
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.headerTop}>
                <Pressable
                  style={styles.backButton}
                  onPress={() => router.back()}
                >
                  <ArrowLeft size={20} color={colors.primary} />
                </Pressable>

                <Pressable
                  style={styles.addButton}
                  onPress={() => router.push("/purchases/new")}
                >
                  <Plus size={19} color={colors.onPrimary} />
                  <Text style={styles.addButtonText}>New Purchase</Text>
                </Pressable>
              </View>

              <Text style={styles.headerEyebrow}>INVENTORY MANAGEMENT</Text>

              <Text style={styles.headerTitle}>Purchases</Text>

              <Text style={styles.headerSubtitle}>
                Keep track of your stock purchases and expenses.
              </Text>

              <View style={styles.headerFooter}>
                <View style={styles.headerStat}>
                  <ShoppingBag size={16} color={colors.primary} />
                  <Text style={styles.headerStatText}>
                    {purchases.length} purchases
                  </Text>
                </View>

                <View style={styles.headerDot} />

                <View style={styles.headerStat}>
                  <Package size={16} color={colors.primary} />
                  <Text style={styles.headerStatText}>{totalUnits} units</Text>
                </View>
              </View>
            </View>

            {/* Spending overview */}
            <View style={styles.spendingSection}>
              <View style={styles.spendingTop}>
                <View>
                  <Text style={styles.spendingLabel}>TOTAL SPENDING</Text>

                  <Text style={styles.spendingAmount}>
                    {formatMoney(totalSpending)}
                  </Text>
                </View>

                <View style={styles.spendingIcon}>
                  <ArrowUpRight size={23} color={colors.primary} />
                </View>
              </View>

              <Text style={styles.spendingHint}>
                Total value of purchases matching your current search
              </Text>
            </View>

            {/* Search */}
            <View style={styles.searchContainer}>
              <Search size={19} color={colors.textSecondary} />

              <TextInput
                style={styles.searchInput}
                placeholder="Search purchase number..."
                placeholderTextColor={colors.textSecondary}
                value={search}
                onChangeText={setSearch}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {/* History heading */}
            <View style={styles.historyHeader}>
              <View>
                <Text style={styles.sectionTitle}>Purchase history</Text>

                <Text style={styles.sectionSubtitle}>
                  Your recent stock purchases
                </Text>
              </View>

              <Text style={styles.resultCount}>{purchases.length} records</Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator
              size="large"
              color={colors.primary}
              style={styles.loader}
            />
          ) : (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIcon}>
                <ShoppingBag size={30} color={colors.primary} />
              </View>

              <Text style={styles.emptyTitle}>No purchases found</Text>

              <Text style={styles.emptyText}>
                Your saved purchases will appear here.
              </Text>

              <Pressable
                style={styles.emptyButton}
                onPress={() => router.push("/purchases/new")}
              >
                <Plus size={17} color={colors.onPrimary} />

                <Text style={styles.emptyButtonText}>Add first purchase</Text>
              </Pressable>
            </View>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [
              styles.purchaseRow,
              pressed && styles.purchaseRowPressed,
            ]}
            onPress={() =>
              router.push({
                pathname: "/purchases/[id]",
                params: { id: String(item.id) },
              })
            }
          >
            <View style={styles.purchaseIcon}>
              <ShoppingBag size={21} color={colors.primary} />
            </View>

            <View style={styles.purchaseInfo}>
              <View style={styles.purchaseTitleRow}>
                <Text style={styles.purchaseNumber}>
                  {item.purchase_number}
                </Text>

                <View
                  style={[
                    styles.statusBadge,
                    item.status === "received"
                      ? styles.receivedBadge
                      : styles.cancelledBadge,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      item.status === "received"
                        ? styles.receivedText
                        : styles.cancelledText,
                    ]}
                  >
                    {item.status === "received" ? "Received" : "Cancelled"}
                  </Text>
                </View>
              </View>

              <View style={styles.purchaseMeta}>
                <CalendarDays size={13} color={colors.textSecondary} />

                <Text style={styles.purchaseDate}>
                  {formatDate(item.purchase_date)}
                </Text>

                <Text style={styles.metaDot}>·</Text>

                <Text style={styles.purchaseQuantity}>
                  {item.total_quantity} units
                </Text>
              </View>

              <View style={styles.purchaseBottom}>
                <Text style={styles.productTypes}>
                  {item.product_types} product types
                </Text>

                <Text style={styles.purchaseAmount}>
                  {formatMoney(item.total_amount_paisa)}
                </Text>
              </View>
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

function createStyles(colors: any) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },

    listContent: {
      paddingBottom: 35,
      flexGrow: 1,
    },

    // Header
    header: {
      backgroundColor: colors.surface,
      paddingHorizontal: 22,
      paddingTop: 12,
      paddingBottom: 24,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },

    headerTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 28,
    },

    backButton: {
      width: 40,
      height: 40,
      borderRadius: 8,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },

    addButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      backgroundColor: colors.primary,
      paddingHorizontal: 13,
      paddingVertical: 11,
      borderRadius: 8,
    },

    addButtonText: {
      color: colors.onPrimary,
      fontSize: 12,
      fontWeight: "600",
    },

    headerEyebrow: {
      color: colors.primary,
      fontSize: 10,
      fontWeight: "600",
      letterSpacing: 1.5,
    },

    headerTitle: {
      color: colors.text,
      fontSize: 29,
      fontWeight: "700",
      marginTop: 7,
    },

    headerSubtitle: {
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 20,
      marginTop: 5,
    },

    headerFooter: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 22,
      gap: 11,
    },

    headerStat: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
    },

    headerStatText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: "600",
    },

    headerDot: {
      width: 4,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.textSecondary,
    },

    // Spending
    spendingSection: {
      paddingHorizontal: 22,
      paddingTop: 25,
      paddingBottom: 5,
    },

    spendingTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },

    spendingLabel: {
      fontSize: 11,
      fontWeight: "600",
      color: colors.textSecondary,
      letterSpacing: 1,
    },

    spendingAmount: {
      fontSize: 27,
      fontWeight: "700",
      color: colors.text,
      marginTop: 7,
    },

    spendingIcon: {
      width: 46,
      height: 46,
      borderRadius: 10,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },

    spendingHint: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 6,
    },

    // Search
    searchContainer: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.inputBackground,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      marginHorizontal: 20,
      marginTop: 23,
      paddingHorizontal: 15,
      height: 49,
    },

    searchInput: {
      flex: 1,
      marginLeft: 10,
      color: colors.text,
      fontSize: 14,
    },

    // History
    historyHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 22,
      marginTop: 27,
      marginBottom: 13,
    },

    sectionTitle: {
      fontSize: 17,
      fontWeight: "700",
      color: colors.text,
    },

    sectionSubtitle: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 4,
    },

    resultCount: {
      fontSize: 11,
      fontWeight: "600",
      color: colors.primary,
    },

    // Purchase rows
    purchaseRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      marginHorizontal: 20,
      paddingVertical: 17,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },

    purchaseRowPressed: {
      opacity: 0.65,
    },

    purchaseIcon: {
      width: 43,
      height: 43,
      borderRadius: 10,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 13,
    },

    purchaseInfo: {
      flex: 1,
    },

    purchaseTitleRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },

    purchaseNumber: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
    },

    statusBadge: {
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 7,
    },

    receivedBadge: {
      backgroundColor: colors.surfaceSecondary,
    },

    cancelledBadge: {
      backgroundColor: colors.surfaceSecondary,
    },

    statusText: {
      fontSize: 10,
      fontWeight: "600",
    },

    receivedText: {
      color: colors.success,
    },

    cancelledText: {
      color: colors.danger,
    },

    purchaseMeta: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 9,
      gap: 6,
    },

    purchaseDate: {
      fontSize: 11,
      color: colors.textSecondary,
    },

    metaDot: {
      color: colors.textSecondary,
    },

    purchaseQuantity: {
      fontSize: 11,
      color: colors.textSecondary,
    },

    purchaseBottom: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 12,
    },

    productTypes: {
      fontSize: 11,
      color: colors.textSecondary,
    },

    purchaseAmount: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.primary,
    },

    // Empty state
    loader: {
      marginTop: 50,
    },

    emptyContainer: {
      alignItems: "center",
      paddingHorizontal: 25,
      paddingTop: 55,
    },

    emptyIcon: {
      width: 65,
      height: 65,
      borderRadius: 22,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },

    emptyTitle: {
      fontSize: 16,
      fontWeight: "700",
      color: colors.text,
      marginTop: 15,
    },

    emptyText: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 6,
      textAlign: "center",
    },

    emptyButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 8,
      marginTop: 19,
    },

    emptyButtonText: {
      color: colors.onPrimary,
      fontSize: 12,
      fontWeight: "600",
    },
  });
}
