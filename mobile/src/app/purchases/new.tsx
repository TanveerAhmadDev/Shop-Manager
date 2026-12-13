import { useFocusEffect, useRouter } from "expo-router";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Package,
  Plus,
  Tag,
  Trash2,
  Truck,
  Wallet,
} from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { getProducts, Product } from "@/database/product-database";
import {
  createPurchase,
  PurchaseItemInput,
} from "@/database/purchase-database";
import { getLocalSuppliers, getShop, LocalSupplier } from "@/database/database";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";

/* -------------------------------------------------------------------------- */
/* Types                                                                       */
/* -------------------------------------------------------------------------- */

type PurchaseLine = {
  product_id: string;
  product_name: string;
  supplier_id: string;
  quantity: string;
  unit_price: string;
};

const H_PAD = 18;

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
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

function formatPrice(amount: number) {
  return `Rs. ${Number(amount || 0).toLocaleString("en-PK", {
    maximumFractionDigits: 2,
  })}`;
}

/* -------------------------------------------------------------------------- */
/* Screen                                                                      */
/* -------------------------------------------------------------------------- */

export default function NewPurchaseScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();

  const [products, setProducts] = useState<Product[]>([]);
  const [lines, setLines] = useState<PurchaseLine[]>([]);

  const [suppliers, setSuppliers] = useState<LocalSupplier[]>([]);
  const [supplierPickerIndex, setSupplierPickerIndex] = useState<number | null>(
    null,
  );

  const [showProducts, setShowProducts] = useState(false);
  const [transportCost, setTransportCost] = useState("");
  const [otherCost, setOtherCost] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  /* ----------------------------- Load data -------------------------------- */

  useFocusEffect(
    useCallback(() => {
      setProducts(getProducts().filter((product) => product.is_active === 1));

      const shop = getShop();

      if (shop) {
        setSuppliers(getLocalSuppliers(shop.id));
      } else {
        setSuppliers([]);
      }
    }, []),
  );

  /* --------------------------- Product actions ---------------------------- */

  const addProduct = (product: Product) => {
    if (lines.some((line) => line.product_id === product.id)) {
      Alert.alert("Already added", "This product is already in the purchase.");
      return;
    }

    setLines((previous) => [
      ...previous,
      {
        product_id: product.id,
        product_name: product.product_name,
        supplier_id: "",
        quantity: "1",
        unit_price: "",
      },
    ]);

    setShowProducts(false);
  };

  const updateLine = (
    index: number,
    field: "quantity" | "unit_price",
    value: string,
  ) => {
    setLines((previous) =>
      previous.map((line, i) =>
        i === index ? { ...line, [field]: value } : line,
      ),
    );
  };

  const updateLineSupplier = (index: number, supplierId: string) => {
    setLines((previous) =>
      previous.map((line, i) =>
        i === index ? { ...line, supplier_id: supplierId } : line,
      ),
    );

    setSupplierPickerIndex(null);
  };

  const removeLine = (index: number) => {
    setLines((previous) => previous.filter((_, i) => i !== index));

    setSupplierPickerIndex((current) => {
      if (current === null) return null;
      if (current === index) return null;
      if (current > index) return current - 1;
      return current;
    });
  };

  /* ---------------------------- Calculations ------------------------------- */

  const subtotal = lines.reduce((total, line) => {
    const quantity = Number(line.quantity) || 0;
    const price = Number(line.unit_price) || 0;

    return total + quantity * price;
  }, 0);

  const totalQuantity = lines.reduce(
    (total, line) => total + (Number(line.quantity) || 0),
    0,
  );

  const transport = Number(transportCost) || 0;
  const other = Number(otherCost) || 0;
  const grandTotal = subtotal + transport + other;

  const availableProducts = products.filter(
    (product) => !lines.some((line) => line.product_id === product.id),
  );

  /* ------------------------------ Save ------------------------------------ */

  const handleSave = () => {
    if (saving) return;

    if (lines.length === 0) {
      Alert.alert("Required", "Please add at least one product.");
      return;
    }

    for (const line of lines) {
      if (
        !Number.isInteger(Number(line.quantity)) ||
        Number(line.quantity) <= 0
      ) {
        Alert.alert("Invalid quantity", "Enter a valid quantity.");
        return;
      }

      if (
        line.unit_price.trim() === "" ||
        !Number.isFinite(Number(line.unit_price)) ||
        Number(line.unit_price) < 0
      ) {
        Alert.alert("Invalid price", "Enter a valid buying price.");
        return;
      }

      if (!line.supplier_id) {
        Alert.alert(
          "Supplier Required",
          `Please select a supplier for ${line.product_name}.`,
        );
        return;
      }
    }

    if (
      transportCost.trim() !== "" &&
      (!Number.isFinite(transport) || transport < 0)
    ) {
      Alert.alert("Invalid transport cost", "Enter a valid amount.");
      return;
    }

    if (otherCost.trim() !== "" && (!Number.isFinite(other) || other < 0)) {
      Alert.alert("Invalid other cost", "Enter a valid amount.");
      return;
    }

    const purchaseItems: PurchaseItemInput[] = lines.map((line) => ({
      product_id: line.product_id,
      supplier_id: line.supplier_id,
      quantity: Number(line.quantity),
      unit_purchase_price_paisa: Math.round(Number(line.unit_price) * 100),
    }));

    try {
      setSaving(true);

      const result = createPurchase({
        purchase_date: new Date().toISOString().slice(0, 10),
        transport_cost_paisa: Math.round(transport * 100),
        other_cost_paisa: Math.round(other * 100),
        notes,
        items: purchaseItems,
      });

      Alert.alert(
        "Purchase Saved",
        `${result.purchase_number} was saved successfully.\n\nTotal: ${formatPrice(result.total_amount_paisa / 100)}\n\nInventory items have been generated.`,
        [
          {
            text: "View Inventory",
            onPress: () => router.replace("/(tabs)/inventory"),
          },
        ],
      );
    } catch (error) {
      Alert.alert(
        "Purchase Error",
        error instanceof Error ? error.message : "Could not save purchase.",
      );
    } finally {
      setSaving(false);
    }
  };

  /* -------------------------------- Render -------------------------------- */

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.container}>
      {/* Sales-style compact header */}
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

        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle} accessibilityRole="header">
            New Purchase
          </Text>
          <Text style={styles.headerSubtitle}>
            Record incoming furniture stock
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        {/* Purchase summary */}
        <View style={styles.statsCard}>
          <Text style={styles.statsLabel}>Grand Total</Text>

          <Text
            style={styles.statsValue}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatPrice(grandTotal)}
          </Text>

          <View style={styles.statsDivider} />

          <View style={styles.statsBottom}>
            <View style={styles.statsColumn}>
              <View style={styles.statsLabelRow}>
                <View
                  style={[styles.statsDot, { backgroundColor: "#4ADE80" }]}
                />
                <Text style={styles.statsSmallLabel}>Products</Text>
              </View>
              <Text style={styles.statsSmall}>{lines.length}</Text>
            </View>

            <View style={styles.statsColumn}>
              <View style={styles.statsLabelRow}>
                <View
                  style={[styles.statsDot, { backgroundColor: "#FBBF24" }]}
                />
                <Text style={styles.statsSmallLabel}>Total Units</Text>
              </View>
              <Text style={styles.statsSmall}>{totalQuantity}</Text>
            </View>

            <View style={styles.statsColumn}>
              <View style={styles.statsLabelRow}>
                <View
                  style={[styles.statsDot, { backgroundColor: "#93C5FD" }]}
                />
                <Text style={styles.statsSmallLabel}>Extra Costs</Text>
              </View>
              <Text
                style={styles.statsSmall}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {formatPrice(transport + other)}
              </Text>
            </View>
          </View>
        </View>

        {/* Purchase Items heading */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionHeadingText}>
            <Text style={styles.sectionTitle}>Purchase Items</Text>
            <Text style={styles.sectionSubtitle}>
              Add products and their buying prices
            </Text>
          </View>

          <Text style={styles.sectionCount}>
            {lines.length} {lines.length === 1 ? "item" : "items"}
          </Text>
        </View>

        {/* Empty products */}
        {lines.length === 0 ? (
          <View style={styles.emptyItems}>
            <View style={styles.emptyIcon}>
              <Package size={26} color={colors.primary} />
            </View>

            <Text style={styles.emptyTitle}>No products added</Text>

            <Text style={styles.emptySubtitle}>
              Start by selecting furniture products for this purchase.
            </Text>
          </View>
        ) : (
          lines.map((line, index) => {
            const selectedSupplier = suppliers.find(
              (supplier) => supplier.id === line.supplier_id,
            );

            const itemTotal =
              (Number(line.quantity) || 0) * (Number(line.unit_price) || 0);

            return (
              <View key={line.product_id} style={styles.productCard}>
                {/* Product heading */}
                <View style={styles.productCardHeader}>
                  <View style={styles.productNumber}>
                    <Text style={styles.productNumberText}>{index + 1}</Text>
                  </View>

                  <View style={styles.productCardInfo}>
                    <Text style={styles.productName} numberOfLines={2}>
                      {line.product_name}
                    </Text>
                    <Text style={styles.productCaption}>Purchase item</Text>
                  </View>

                  <Pressable
                    style={styles.removeButton}
                    onPress={() => removeLine(index)}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${line.product_name}`}
                    hitSlop={5}
                  >
                    <Trash2 size={17} color={colors.danger} />
                  </Pressable>
                </View>

                {/* Supplier selection */}
                <View style={styles.supplierSection}>
                  <Text style={styles.inputLabel}>Supplier *</Text>

                  <Pressable
                    style={[
                      styles.supplierSelector,
                      supplierPickerIndex === index &&
                        styles.supplierSelectorActive,
                    ]}
                    onPress={() =>
                      setSupplierPickerIndex(
                        supplierPickerIndex === index ? null : index,
                      )
                    }
                    accessibilityRole="button"
                  >
                    <Truck size={17} color={colors.primary} />

                    <Text
                      style={[
                        styles.supplierSelectorText,
                        !line.supplier_id && styles.supplierPlaceholder,
                      ]}
                      numberOfLines={1}
                    >
                      {selectedSupplier?.supplier_name ?? "Select supplier"}
                    </Text>

                    {supplierPickerIndex === index ? (
                      <ChevronUp size={18} color={colors.primary} />
                    ) : (
                      <ChevronDown size={18} color={colors.textSecondary} />
                    )}
                  </Pressable>

                  {supplierPickerIndex === index && (
                    <View style={styles.supplierOptions}>
                      {suppliers.length === 0 ? (
                        <Text style={styles.emptySupplierText}>
                          No suppliers available. Add a supplier first.
                        </Text>
                      ) : (
                        suppliers.map((supplier) => (
                          <Pressable
                            key={supplier.id}
                            style={styles.supplierOption}
                            onPress={() =>
                              updateLineSupplier(index, supplier.id)
                            }
                          >
                            <View style={styles.supplierOptionInfo}>
                              <Text style={styles.supplierOptionName}>
                                {supplier.supplier_name}
                              </Text>

                              {supplier.phone ? (
                                <Text style={styles.supplierOptionPhone}>
                                  {supplier.phone}
                                </Text>
                              ) : null}
                            </View>

                            {line.supplier_id === supplier.id ? (
                              <Check size={18} color={colors.primary} />
                            ) : null}
                          </Pressable>
                        ))
                      )}

                      <Pressable
                        style={styles.addSupplierOption}
                        onPress={() => {
                          setSupplierPickerIndex(null);
                          router.push("/suppliers/new");
                        }}
                      >
                        <Plus size={17} color={colors.primary} />
                        <Text style={styles.addSupplierOptionText}>
                          Add New Supplier
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>

                {/* Quantity and buying price */}
                <View style={styles.inputRow}>
                  <View style={styles.inputColumn}>
                    <Text style={styles.inputLabel}>Quantity</Text>
                    <TextInput
                      style={styles.input}
                      value={line.quantity}
                      onChangeText={(value) =>
                        updateLine(index, "quantity", value)
                      }
                      keyboardType="number-pad"
                      placeholder="1"
                      placeholderTextColor={colors.textTertiary}
                      selectTextOnFocus
                    />
                  </View>

                  <View style={styles.inputColumn}>
                    <Text style={styles.inputLabel}>Buying Price (Rs.)</Text>
                    <TextInput
                      style={styles.input}
                      value={line.unit_price}
                      onChangeText={(value) =>
                        updateLine(index, "unit_price", value)
                      }
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor={colors.textTertiary}
                      selectTextOnFocus
                    />
                  </View>
                </View>

                {/* Item total */}
                <View style={styles.lineTotalRow}>
                  <Text style={styles.lineTotalLabel}>Item Total</Text>
                  <Text style={styles.lineTotalValue}>
                    {formatPrice(itemTotal)}
                  </Text>
                </View>
              </View>
            );
          })
        )}

        {/* Add product button */}
        <Pressable
          style={({ pressed }) => [
            styles.addProductButton,
            pressed && styles.pressed,
          ]}
          onPress={() => {
            setSupplierPickerIndex(null);
            setShowProducts((previous) => !previous);
          }}
          accessibilityRole="button"
        >
          <View style={styles.addProductIcon}>
            <Plus size={18} color={colors.primary} />
          </View>

          <Text style={styles.addProductText}>Add Product</Text>

          {showProducts ? (
            <ChevronUp size={18} color={colors.primary} />
          ) : (
            <ChevronDown size={18} color={colors.primary} />
          )}
        </Pressable>

        {/* Product selection list */}
        {showProducts && (
          <View style={styles.productList}>
            <Text style={styles.productListTitle}>Select a Product</Text>

            {availableProducts.length === 0 ? (
              <Text style={styles.emptyProductText}>
                No more active products available. Create a product first if you
                need to add another one.
              </Text>
            ) : (
              availableProducts.map((product) => (
                <Pressable
                  key={product.id}
                  style={styles.productOption}
                  onPress={() => addProduct(product)}
                >
                  <View style={styles.optionIcon}>
                    <Tag size={16} color={colors.primary} />
                  </View>

                  <Text style={styles.optionName} numberOfLines={2}>
                    {product.product_name}
                  </Text>

                  <Plus size={18} color={colors.primary} />
                </Pressable>
              ))
            )}
          </View>
        )}

        {/* Additional Expenses */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionHeadingText}>
            <Text style={styles.sectionTitle}>Additional Expenses</Text>
            <Text style={styles.sectionSubtitle}>
              Costs related to bringing stock into your shop
            </Text>
          </View>
        </View>

        <View style={styles.expenseCard}>
          <View style={styles.expenseField}>
            <Text style={styles.inputLabel}>Transport Cost (Rs.)</Text>
            <TextInput
              style={styles.input}
              value={transportCost}
              onChangeText={setTransportCost}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textTertiary}
            />
          </View>

          <View style={styles.expenseField}>
            <Text style={styles.inputLabel}>Other Expenses (Rs.)</Text>
            <TextInput
              style={styles.input}
              value={otherCost}
              onChangeText={setOtherCost}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textTertiary}
            />
          </View>

          <View style={styles.notesContainer}>
            <Text style={styles.inputLabel}>Purchase Notes</Text>
            <TextInput
              style={[styles.input, styles.notesInput]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Add any additional information..."
              placeholderTextColor={colors.textTertiary}
              multiline
              textAlignVertical="top"
            />
          </View>
        </View>

        {/* Purchase Summary */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionHeadingText}>
            <Text style={styles.sectionTitle}>Purchase Summary</Text>
            <Text style={styles.sectionSubtitle}>
              Review the total purchase cost
            </Text>
          </View>
        </View>

        <View style={styles.summaryCard}>
          <SummaryRow
            label="Products Subtotal"
            value={formatPrice(subtotal)}
            styles={styles}
          />
          <SummaryRow
            label="Transport Cost"
            value={formatPrice(transport)}
            styles={styles}
          />
          <SummaryRow
            label="Other Expenses"
            value={formatPrice(other)}
            styles={styles}
          />

          <View style={styles.summaryDivider} />

          <Text style={styles.grandTotalLabel}>Grand Total</Text>
          <Text
            style={styles.grandTotalValue}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatPrice(grandTotal)}
          </Text>

          <Text style={styles.summaryNote}>
            Total cost including additional expenses
          </Text>
        </View>

        {/* Save purchase */}
        <Pressable
          style={({ pressed }) => [
            styles.saveButton,
            saving && styles.disabledButton,
            pressed && !saving && styles.pressed,
          ]}
          onPress={handleSave}
          disabled={saving}
          accessibilityRole="button"
        >
          <Check size={19} color={colors.onPrimary} />
          <Text style={styles.saveButtonText}>
            {saving ? "Saving Purchase..." : "Save Purchase"}
          </Text>
        </Pressable>

        <Text style={styles.footerNote}>
          Inventory items will be generated automatically after saving.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

/* -------------------------------------------------------------------------- */
/* Summary row                                                                 */
/* -------------------------------------------------------------------------- */

function SummaryRow({
  label,
  value,
  styles,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.summaryRow}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Styles                                                                      */
/* -------------------------------------------------------------------------- */

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },

    scroll: {
      flex: 1,
    },

    content: {
      paddingHorizontal: H_PAD,
      paddingTop: 14,
      paddingBottom: 40,
    },

    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },

    pressed: {
      opacity: 0.75,
      transform: [{ scale: 0.985 }],
    },

    /* Header - matches Sales */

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

    headerInfo: {
      flex: 1,
      minWidth: 0,
    },

    headerTitle: {
      fontSize: 24,
      fontWeight: "600",
      color: colors.text,
    },

    headerSubtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      marginTop: 1,
    },

    /* Primary summary card - matches Sales */

    statsCard: {
      backgroundColor: colors.primary,
      borderRadius: 16,
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 14,
      marginBottom: 20,
      ...cardElevation,
    },

    statsLabel: {
      color: colors.onHeader,
      fontSize: 13,
      fontWeight: "500",
    },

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

    statsBottom: {
      flexDirection: "row",
      gap: 14,
    },

    statsColumn: {
      flex: 1,
      minWidth: 0,
    },

    statsLabelRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },

    statsDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },

    statsSmallLabel: {
      color: colors.onHeader,
      fontSize: 11,
    },

    statsSmall: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: "600",
      marginTop: 5,
      fontVariant: ["tabular-nums"],
    },

    /* Section headings */

    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
      marginTop: 4,
      minHeight: 32,
    },

    sectionHeadingText: {
      flex: 1,
      minWidth: 0,
    },

    sectionTitle: {
      fontSize: 17,
      fontWeight: "700",
      letterSpacing: -0.2,
      color: colors.text,
    },

    sectionSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 3,
    },

    sectionCount: {
      fontSize: 12,
      color: colors.textSecondary,
      marginLeft: 8,
    },

    /* Empty state */

    emptyItems: {
      alignItems: "center",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderRadius: 14,
      paddingHorizontal: 24,
      paddingVertical: 30,
      marginBottom: 12,
    },

    emptyIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },

    emptyTitle: {
      fontSize: 16,
      fontWeight: "700",
      color: colors.text,
      marginTop: 14,
    },

    emptySubtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 19,
      textAlign: "center",
      marginTop: 6,
    },

    /* Product cards - matches SaleCard */

    productCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 14,
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: colors.border,
      marginBottom: 12,
      overflow: "visible",
      ...cardElevation,
    },

    productCardHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 14,
    },

    productNumber: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },

    productNumberText: {
      color: colors.primary,
      fontWeight: "700",
      fontSize: 13,
    },

    productCardInfo: {
      flex: 1,
      minWidth: 0,
    },

    productName: {
      fontSize: 15,
      fontWeight: "600",
      color: colors.text,
    },

    productCaption: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },

    removeButton: {
      width: 34,
      height: 34,
      borderRadius: 8,
      backgroundColor: colors.dangerSoft,
      alignItems: "center",
      justifyContent: "center",
    },

    /* Inputs */

    inputLabel: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: "600",
      marginBottom: 7,
    },

    input: {
      minHeight: 46,
      backgroundColor: colors.inputBackground,
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: Platform.OS === "android" ? 9 : 11,
      fontSize: 14,
      color: colors.text,
    },

    inputRow: {
      flexDirection: "row",
      gap: 10,
    },

    inputColumn: {
      flex: 1,
      minWidth: 0,
    },

    /* Supplier selector */

    supplierSection: {
      marginBottom: 14,
    },

    supplierSelector: {
      minHeight: 46,
      backgroundColor: colors.inputBackground,
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },

    supplierSelectorActive: {
      borderColor: colors.primary,
    },

    supplierSelectorText: {
      flex: 1,
      minWidth: 0,
      color: colors.text,
      fontSize: 13,
      fontWeight: "600",
    },

    supplierPlaceholder: {
      color: colors.textTertiary,
      fontWeight: "400",
    },

    supplierOptions: {
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: colors.border,
      borderRadius: 10,
      marginTop: 7,
      paddingHorizontal: 12,
    },

    supplierOption: {
      minHeight: 53,
      flexDirection: "row",
      alignItems: "center",
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      paddingVertical: 9,
      gap: 10,
    },

    supplierOptionInfo: {
      flex: 1,
      minWidth: 0,
    },

    supplierOptionName: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
    },

    supplierOptionPhone: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 3,
    },

    emptySupplierText: {
      color: colors.textSecondary,
      fontSize: 12,
      paddingVertical: 13,
    },

    addSupplierOption: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingVertical: 13,
    },

    addSupplierOptionText: {
      color: colors.primary,
      fontSize: 13,
      fontWeight: "600",
    },

    /* Item total */

    lineTotalRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      borderTopWidth: StyleSheet.hairlineWidth * 2,
      borderTopColor: colors.border,
      marginTop: 14,
      paddingTop: 11,
    },

    lineTotalLabel: {
      fontSize: 12,
      color: colors.textSecondary,
    },

    lineTotalValue: {
      fontSize: 14,
      color: colors.primary,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },

    /* Add product */

    addProductButton: {
      minHeight: 48,
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.primary,
      paddingHorizontal: 13,
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
      marginBottom: 22,
    },

    addProductIcon: {
      width: 28,
      height: 28,
      borderRadius: 8,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },

    addProductText: {
      color: colors.primary,
      fontWeight: "600",
      fontSize: 13,
      flex: 1,
    },

    productList: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: colors.border,
      padding: 13,
      marginTop: -10,
      marginBottom: 22,
    },

    productListTitle: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.text,
      marginBottom: 8,
    },

    emptyProductText: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 19,
      paddingVertical: 10,
    },

    productOption: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 11,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      gap: 10,
    },

    optionIcon: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },

    optionName: {
      flex: 1,
      minWidth: 0,
      fontSize: 13,
      color: colors.text,
      fontWeight: "600",
    },

    /* Expenses */

    expenseCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 22,
      ...cardElevation,
    },

    expenseField: {
      marginBottom: 15,
    },

    notesContainer: {
      marginTop: 1,
    },

    notesInput: {
      minHeight: 90,
      textAlignVertical: "top",
    },

    /* Purchase summary */

    summaryCard: {
      backgroundColor: colors.primary,
      borderRadius: 16,
      padding: 18,
      marginBottom: 16,
      ...cardElevation,
    },

    summaryRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 14,
      gap: 12,
    },

    summaryLabel: {
      fontSize: 12,
      color: colors.onHeader,
    },

    summaryValue: {
      fontSize: 13,
      color: colors.onPrimary,
      fontWeight: "600",
      fontVariant: ["tabular-nums"],
    },

    summaryDivider: {
      height: StyleSheet.hairlineWidth * 2,
      backgroundColor: "rgba(255,255,255,0.28)",
      marginVertical: 5,
    },

    grandTotalLabel: {
      color: colors.onHeader,
      fontSize: 13,
      marginTop: 9,
    },

    grandTotalValue: {
      color: colors.onPrimary,
      fontSize: 28,
      fontWeight: "700",
      marginTop: 4,
      letterSpacing: -0.4,
      fontVariant: ["tabular-nums"],
    },

    summaryNote: {
      color: colors.onHeader,
      fontSize: 11,
      marginTop: 5,
    },

    /* Save button */

    saveButton: {
      minHeight: 50,
      backgroundColor: colors.primary,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 9,
      paddingHorizontal: 16,
      borderRadius: 12,
    },

    saveButtonText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: "700",
    },

    disabledButton: {
      opacity: 0.6,
    },

    footerNote: {
      textAlign: "center",
      color: colors.textSecondary,
      fontSize: 11,
      marginTop: 12,
      lineHeight: 17,
    },
  });
