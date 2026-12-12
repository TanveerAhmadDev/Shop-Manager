import { router } from "expo-router";
import {
  ArrowLeft,
  Store,
  User,
  Phone,
  Hash,
  Cloud,
  ShieldCheck,
} from "lucide-react-native";

import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Pressable,
  ActivityIndicator,
} from "react-native";

import { useMemo, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";

import { db, getShop } from "@/database/database";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";

import { syncShop } from "@/services/shop-sync";
import { syncCategories } from "@/services/category-sync";
import { syncProducts } from "@/services/product-sync";
import { syncPurchases } from "@/services/purchase/purchase-sync";
import { downloadProducts } from "@/services/product-download";
import { syncCustomers } from "@/services/customer-sync";
import { syncPayments, syncSales } from "@/services/sales-sync";
import { downloadWarrantyPolicies } from "@/services/warranty-policy-download";

function getPendingCategoryCount() {
  const result = db.getFirstSync<{ count: number }>(
    `SELECT COUNT(*) AS count
     FROM sync_queue
     WHERE entity_type = 'categories'
       AND operation = 'upsert';`,
  );

  return result?.count ?? 0;
}

function getPendingProductCount() {
  const result = db.getFirstSync<{ count: number }>(
    `SELECT COUNT(*) AS count
     FROM sync_queue
     WHERE entity_type = 'products'
       AND operation = 'upsert';`,
  );

  return result?.count ?? 0;
}

function getPendingPurchaseCount() {
  const result = db.getFirstSync<{ count: number }>(
    `SELECT COUNT(*) AS count
     FROM sync_queue
     WHERE entity_type = 'purchases'
       AND operation = 'upsert';`,
  );

  return result?.count ?? 0;
}

function getPendingCustomerCount() {
  const result = db.getFirstSync<{ count: number }>(
    `SELECT COUNT(*) AS count
     FROM sync_queue
     WHERE entity_type = 'customers'
       AND operation = 'upsert';`,
  );

  return result?.count ?? 0;
}

function getPendingSaleCount() {
  const result = db.getFirstSync<{ count: number }>(
    `SELECT COUNT(*) AS count
     FROM sync_queue
     WHERE entity_type = 'sales'
       AND operation = 'upsert';`,
  );

  return result?.count ?? 0;
}

export default function ShopProfileScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [pendingCategoryCount, setPendingCategoryCount] = useState(
    getPendingCategoryCount(),
  );

  const [pendingProductCount, setPendingProductCount] = useState(
    getPendingProductCount(),
  );

  const [pendingPurchaseCount, setPendingPurchaseCount] = useState(
    getPendingPurchaseCount(),
  );

  const [pendingCustomerCount, setPendingCustomerCount] = useState(
    getPendingCustomerCount(),
  );

  const [pendingSaleCount, setPendingSaleCount] = useState(
    getPendingSaleCount(),
  );

  const [shop, setShop] = useState(getShop());
  const [syncing, setSyncing] = useState(false);

  async function handleSync() {
    try {
      setSyncing(true);

      await syncShop();

      const categoryResult = await syncCategories();

      const productResult = await syncProducts();

      const downloadResult = await downloadProducts();

      const warrantyCount = await downloadWarrantyPolicies();

      const customerResult = await syncCustomers();

      const purchaseResult = await syncPurchases();

      const saleResult = await syncSales();

      const paymentResult = await syncPayments();

      setShop(getShop());

      setPendingCategoryCount(getPendingCategoryCount());
      setPendingProductCount(getPendingProductCount());
      setPendingPurchaseCount(getPendingPurchaseCount());
      setPendingCustomerCount(getPendingCustomerCount());
      setPendingSaleCount(getPendingSaleCount());

      const hasFailures =
        categoryResult.failed > 0 ||
        productResult.failed > 0 ||
        customerResult.failed > 0 ||
        purchaseResult.failed > 0 ||
        saleResult.failed > 0;

      Alert.alert(
        hasFailures ? "Sync Partially Complete" : "Sync Complete",
        `Shop: information checked.
${categoryResult.message}
${productResult.message}
${downloadResult.message}

${customerResult.message}

Purchases synchronized: ${purchaseResult.synced}
Purchases failed: ${purchaseResult.failed}
${
  purchaseResult.errors.length > 0
    ? "\nErrors:\n" + purchaseResult.errors.join("\n")
    : ""
}
Warranty policies downloaded: ${warrantyCount}
Sales synchronized: ${saleResult.synced}
Sales failed: ${saleResult.failed}
${
  saleResult.errors.length > 0
    ? "\nSale Errors:\n" + saleResult.errors.join("\n")
    : ""
}`,
      );
    } catch (error) {
      setShop(getShop());

      setPendingCategoryCount(getPendingCategoryCount());
      setPendingProductCount(getPendingProductCount());
      setPendingPurchaseCount(getPendingPurchaseCount());
      setPendingCustomerCount(getPendingCustomerCount());
      setPendingSaleCount(getPendingSaleCount());

      Alert.alert(
        "Sync Failed",
        error instanceof Error
          ? error.message
          : "Could not synchronize information.",
      );
    } finally {
      setSyncing(false);
    }
  }

  const profileItems = [
    {
      label: "Shop Name",
      value: shop?.shop_name,
      icon: Store,
    },
    {
      label: "Owner Name",
      value: shop?.owner_name,
      icon: User,
    },
    {
      label: "Phone Number",
      value: shop?.phone,
      icon: Phone,
    },
    {
      label: "Model Code Prefix",
      value: shop?.model_code_prefix,
      icon: Hash,
    },
    {
      label: "Email Address",
      value: shop?.email,
      icon: Store,
    },
    {
      label: "Shop Address",
      value: shop?.address,
      icon: Store,
    },
    {
      label: "Cloud Status",
      value: shop?.sync_status === "synced" ? "Connected" : "Pending Sync",
      icon: Cloud,
    },
  ];

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            style={[styles.backButton, { backgroundColor: colors.surface }]}
          >
            <ArrowLeft size={22} color={colors.text} />
          </Pressable>

          <Text style={[styles.title, { color: colors.text }]}>
            Shop Profile
          </Text>
        </View>

        {shop ? (
          <>
            {/* Shop Information Card */}
            <View
              style={[
                styles.shopCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.shopIcon,
                  { backgroundColor: colors.iconBackground },
                ]}
              >
                <Store size={30} color={colors.primary} />
              </View>

              <Text style={[styles.shopName, { color: colors.text }]}>
                {shop.shop_name}
              </Text>

              <Text
                style={[styles.shopSubtitle, { color: colors.textSecondary }]}
              >
                Shop Information
              </Text>
            </View>

            {/* Shop Details */}
            <Text
              style={[styles.sectionTitle, { color: colors.textSecondary }]}
            >
              SHOP DETAILS
            </Text>

            <View
              style={[
                styles.detailsCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              {profileItems.map((item, index) => {
                const Icon = item.icon;

                return (
                  <View
                    key={item.label}
                    style={[
                      styles.detailItem,
                      index !== profileItems.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: colors.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.detailIcon,
                        { backgroundColor: colors.iconBackground },
                      ]}
                    >
                      <Icon size={19} color={colors.primary} />
                    </View>

                    <View style={styles.detailText}>
                      <Text
                        style={[styles.label, { color: colors.textSecondary }]}
                      >
                        {item.label}
                      </Text>

                      <Text style={[styles.value, { color: colors.text }]}>
                        {item.value || "Not available"}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>

            <Text
              style={[
                styles.sectionTitle,
                {
                  color: colors.textSecondary,
                  marginTop: 28,
                },
              ]}
            >
              SHOP SETTINGS
            </Text>

            {/* Warranty Settings */}
            <Pressable
              style={[
                styles.warrantyButton,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
              onPress={() => router.push("/warranty-settings")}
            >
              <View
                style={[
                  styles.warrantyIcon,
                  { backgroundColor: colors.iconBackground },
                ]}
              >
                <ShieldCheck size={22} color={colors.primary} />
              </View>

              <View style={styles.warrantyText}>
                <Text style={[styles.warrantyTitle, { color: colors.text }]}>
                  Warranty Settings
                </Text>

                <Text
                  style={[
                    styles.warrantySubtitle,
                    { color: colors.textSecondary },
                  ]}
                >
                  Create and manage your shop warranty policies
                </Text>
              </View>
            </Pressable>

            {/* Edit Shop */}
            <Pressable
              style={[styles.editButton, { backgroundColor: colors.primary }]}
              onPress={() => router.push("/edit-shop")}
            >
              <Text style={styles.editButtonText}>Edit Shop Information</Text>
            </Pressable>

            {/* Shop Settings */}
          </>
        ) : (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              No shop information found on this device.
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      padding: 20,
    },

    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      marginTop: 12,
      marginBottom: 24,
    },

    backButton: {
      width: 40,
      height: 40,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },

    title: {
      fontSize: 23,
      fontWeight: "600",
    },

    shopCard: {
      borderRadius: 10,
      padding: 24,
      alignItems: "center",
      borderWidth: 1,
      marginBottom: 28,
    },

    shopIcon: {
      width: 64,
      height: 64,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 14,
    },

    shopName: {
      fontSize: 19,
      fontWeight: "600",
      textAlign: "center",
    },

    shopSubtitle: {
      fontSize: 13,
      marginTop: 5,
    },

    sectionTitle: {
      fontSize: 11,
      fontWeight: "600",
      letterSpacing: 0.8,
      marginBottom: 10,
    },

    detailsCard: {
      borderRadius: 10,
      borderWidth: 1,
      overflow: "hidden",
    },

    detailItem: {
      flexDirection: "row",
      alignItems: "center",
      padding: 15,
      gap: 12,
    },

    detailIcon: {
      width: 38,
      height: 38,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },

    detailText: {
      flex: 1,
    },

    label: {
      fontSize: 12,
    },

    value: {
      fontSize: 14,
      fontWeight: "600",
      marginTop: 4,
    },

    editButton: {
      paddingVertical: 15,
      borderRadius: 8,
      alignItems: "center",
      marginTop: 20,
    },

    editButtonText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: "600",
    },

    warrantyButton: {
      borderRadius: 10,
      borderWidth: 1,
      padding: 16,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      marginTop: 2,
    },

    warrantyIcon: {
      width: 44,
      height: 44,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },

    warrantyText: {
      flex: 1,
    },

    warrantyTitle: {
      fontSize: 15,
      fontWeight: "600",
    },

    warrantySubtitle: {
      fontSize: 12,
      marginTop: 4,
    },

    syncButton: {
      backgroundColor: colors.successSolid,
      paddingVertical: 15,
      borderRadius: 8,
      alignItems: "center",
      marginTop: 20,
    },

    syncButtonDisabled: {
      opacity: 0.7,
    },

    syncButtonText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: "600",
    },

    cloudId: {
      textAlign: "center",
      fontSize: 11,
      marginTop: 18,
    },

    emptyCard: {
      padding: 24,
      borderRadius: 10,
    },

    emptyText: {
      textAlign: "center",
    },
  });
