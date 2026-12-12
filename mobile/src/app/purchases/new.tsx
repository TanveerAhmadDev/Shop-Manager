import { useFocusEffect, useRouter } from "expo-router";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Package,
  Plus,
  Receipt,
  Tag,
  Trash2,
  Truck,
  Wallet,
  X,
} from "lucide-react-native";
import { useMemo, useCallback, useState } from "react";
import {
  Alert,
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


type PurchaseLine = {
  product_id: string;
  product_name: string;
  supplier_id: string;
  quantity: string;
  unit_price: string;
};

function formatPrice(amount: number) {
  return `Rs. ${amount.toLocaleString("en-PK", {
    maximumFractionDigits: 2,
  })}`;
}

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
  };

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

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <ArrowLeft size={21} color={colors.onPrimary} />
          </Pressable>

          <View style={styles.headerInfo}>
            <Text style={styles.headerTitle}>New Purchase</Text>
            <Text style={styles.headerSubtitle}>
              Record incoming furniture stock
            </Text>
          </View>

          <View style={styles.headerIcon}>
            <Receipt size={23} color={colors.onPrimary} />
          </View>
        </View>

        <View style={styles.headerStats}>
          <View style={styles.headerStat}>
            <Package size={18} color={colors.onHeader} />
            <View>
              <Text style={styles.headerStatValue}>{lines.length}</Text>
              <Text style={styles.headerStatLabel}>Products</Text>
            </View>
          </View>

          <View style={styles.headerStatDivider} />

          <View style={styles.headerStat}>
            <Tag size={18} color={colors.onHeader} />
            <View>
              <Text style={styles.headerStatValue}>{totalQuantity}</Text>
              <Text style={styles.headerStatLabel}>Total Units</Text>
            </View>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Purchase Items */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Purchase Items</Text>
            <Text style={styles.sectionSubtitle}>
              Add products and their buying prices
            </Text>
          </View>

          <View style={styles.sectionIcon}>
            <Package size={20} color={colors.primary} />
          </View>
        </View>

        {lines.length === 0 ? (
          <View style={styles.emptyItems}>
            <View style={styles.emptyIcon}>
              <Package size={30} color={colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>No products added</Text>
            <Text style={styles.emptySubtitle}>
              Start by selecting furniture products for this purchase.
            </Text>
          </View>
        ) : (
          lines.map((line, index) => (
            <View key={line.product_id} style={styles.productCard}>
              <View style={styles.productCardHeader}>
                <View style={styles.productNumber}>
                  <Text style={styles.productNumberText}>{index + 1}</Text>
                </View>

                <View style={styles.productCardInfo}>
                  <Text style={styles.productName}>{line.product_name}</Text>
                  <Text style={styles.productCaption}>Purchase item</Text>
                </View>

                <Pressable
                  style={styles.removeButton}
                  onPress={() => removeLine(index)}
                >
                  <Trash2 size={18} color={colors.danger} />
                </Pressable>
              </View>
              {/* Supplier Selection */}
              <View style={styles.supplierSection}>
                <Text style={styles.inputLabel}>Supplier *</Text>

                <Pressable
                  style={styles.supplierSelector}
                  onPress={() =>
                    setSupplierPickerIndex(
                      supplierPickerIndex === index ? null : index,
                    )
                  }
                >
                  <Truck size={18} color={colors.primary} />

                  <Text
                    style={[
                      styles.supplierSelectorText,
                      !line.supplier_id && styles.supplierPlaceholder,
                    ]}
                  >
                    {suppliers.find((s) => s.id === line.supplier_id)
                      ?.supplier_name ?? "Select supplier"}
                  </Text>

                  {supplierPickerIndex === index ? (
                    <ChevronUp size={19} color={colors.primary} />
                  ) : (
                    <ChevronDown size={19} color={colors.primary} />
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
                          onPress={() => updateLineSupplier(index, supplier.id)}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.supplierOptionName}>
                              {supplier.supplier_name}
                            </Text>

                            {supplier.phone ? (
                              <Text style={styles.supplierOptionPhone}>
                                {supplier.phone}
                              </Text>
                            ) : null}
                          </View>

                          {line.supplier_id === supplier.id && (
                            <Check size={18} color={colors.primary} />
                          )}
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
                  />
                </View>
              </View>

              <View style={styles.lineTotalRow}>
                <Text style={styles.lineTotalLabel}>Item Total</Text>
                <Text style={styles.lineTotalValue}>
                  {formatPrice(
                    (Number(line.quantity) || 0) *
                      (Number(line.unit_price) || 0),
                  )}
                </Text>
              </View>
            </View>
          ))
        )}

        <Pressable
          style={styles.addProductButton}
          onPress={() => setShowProducts(!showProducts)}
        >
          <View style={styles.addProductIcon}>
            <Plus size={19} color={colors.primary} />
          </View>
          <Text style={styles.addProductText}>Add Product</Text>
          {showProducts ? (
            <ChevronUp size={19} color={colors.primary} />
          ) : (
            <ChevronDown size={19} color={colors.primary} />
          )}
        </Pressable>

        {showProducts && (
          <View style={styles.productList}>
            <Text style={styles.productListTitle}>Select a Product</Text>

            {products.filter(
              (product) =>
                !lines.some((line) => line.product_id === product.id),
            ).length === 0 ? (
              <Text style={styles.emptyProductText}>
                No more active products available. Create a product first if you
                need to add another one.
              </Text>
            ) : (
              products
                .filter(
                  (product) =>
                    !lines.some((line) => line.product_id === product.id),
                )
                .map((product) => (
                  <Pressable
                    key={product.id}
                    style={styles.productOption}
                    onPress={() => addProduct(product)}
                  >
                    <View style={styles.optionIcon}>
                      <Tag size={17} color={colors.primary} />
                    </View>

                    <Text style={styles.optionName}>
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
          <View>
            <Text style={styles.sectionTitle}>Additional Expenses</Text>
            <Text style={styles.sectionSubtitle}>
              Costs related to bringing stock into your shop
            </Text>
          </View>

          <View style={styles.sectionIcon}>
            <Truck size={20} color={colors.primary} />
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
          <View>
            <Text style={styles.sectionTitle}>Purchase Summary</Text>
            <Text style={styles.sectionSubtitle}>
              Review the total purchase cost
            </Text>
          </View>

          <View style={styles.sectionIcon}>
            <Wallet size={20} color={colors.primary} />
          </View>
        </View>

        <View style={styles.summaryCard}>
          <SummaryRow label="Products Subtotal" value={formatPrice(subtotal)} />
          <SummaryRow label="Transport Cost" value={formatPrice(transport)} />
          <SummaryRow label="Other Expenses" value={formatPrice(other)} />

          <View style={styles.summaryDivider} />

          <Text style={styles.grandTotalLabel}>Grand Total</Text>
          <Text style={styles.grandTotalValue}>{formatPrice(grandTotal)}</Text>

          <Text style={styles.summaryNote}>
            Total cost including additional expenses
          </Text>
        </View>

        <Pressable
          style={[styles.saveButton, saving && styles.disabledButton]}
          onPress={handleSave}
          disabled={saving}
        >
          <Check size={20} color={colors.onPrimary} />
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

function SummaryRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.summaryRow}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  supplierSection: {
    marginBottom: 15,
  },

  supplierSelector: {
    minHeight: 48,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  supplierSelectorText: {
    flex: 1,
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
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    marginTop: 7,
    paddingHorizontal: 10,
  },

  supplierOption: {
    minHeight: 53,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: 9,
    gap: 10,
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
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  header: {
    backgroundColor: colors.headerBackground,
    paddingHorizontal: 20,
    paddingTop: 13,
    paddingBottom: 21,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },

  headerTop: {
    flexDirection: "row",
    alignItems: "center",
  },

  backButton: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.13)",
    alignItems: "center",
    justifyContent: "center",
  },

  headerInfo: {
    flex: 1,
    marginLeft: 13,
  },

  headerTitle: {
    color: colors.onPrimary,
    fontSize: 21,
    fontWeight: "700",
  },

  headerSubtitle: {
    color: colors.onHeader,
    fontSize: 12,
    marginTop: 4,
  },

  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.13)",
    alignItems: "center",
    justifyContent: "center",
  },

  headerStats: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.09)",
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 15,
    marginTop: 20,
  },

  headerStat: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },

  headerStatValue: {
    color: colors.onPrimary,
    fontSize: 18,
    fontWeight: "700",
  },

  headerStatLabel: {
    color: colors.onHeader,
    fontSize: 10,
    marginTop: 2,
  },

  headerStatDivider: {
    width: 1,
    height: 32,
    backgroundColor: "rgba(255,255,255,0.2)",
  },

  scroll: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 17,
    paddingTop: 23,
    paddingBottom: 35,
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 13,
    marginTop: 8,
  },

  sectionTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
  },

  sectionSubtitle: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 4,
  },

  sectionIcon: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyItems: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingHorizontal: 25,
    paddingVertical: 28,
    alignItems: "center",
    marginBottom: 12,
  },

  emptyIcon: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.text,
    marginTop: 12,
  },

  emptySubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 5,
  },

  productCard: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 14,
    marginBottom: 11,
  },

  productCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },

  productNumber: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },

  productNumberText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 14,
  },

  productCardInfo: {
    flex: 1,
    marginLeft: 11,
  },

  productName: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
  },

  productCaption: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 3,
  },

  removeButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: colors.dangerSoft,
    alignItems: "center",
    justifyContent: "center",
  },

  inputRow: {
    flexDirection: "row",
    gap: 11,
  },

  inputColumn: {
    flex: 1,
  },

  inputLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 7,
  },

  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.text,
  },

  lineTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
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
  },

  addProductButton: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 8,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    marginBottom: 23,
  },

  addProductIcon: {
    width: 27,
    height: 27,
    borderRadius: 8,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },

  addProductText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 13,
    flex: 1,
  },

  productList: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 13,
    marginTop: -12,
    marginBottom: 22,
  },

  productListTitle: {
    fontSize: 13,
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
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 10,
  },

  optionIcon: {
    width: 33,
    height: 33,
    borderRadius: 8,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },

  optionName: {
    flex: 1,
    fontSize: 13,
    color: colors.text,
    fontWeight: "600",
  },

  expenseCard: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 15,
    marginBottom: 23,
  },

  expenseField: {
    marginBottom: 15,
  },

  notesContainer: {
    marginTop: 2,
  },

  notesInput: {
    minHeight: 90,
    textAlignVertical: "top",
  },

  summaryCard: {
    backgroundColor: colors.headerBackground,
    borderRadius: 17,
    padding: 19,
    marginBottom: 18,
  },

  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },

  summaryLabel: {
    fontSize: 12,
    color: colors.onHeader,
  },

  summaryValue: {
    fontSize: 13,
    color: colors.onPrimary,
    fontWeight: "600",
  },

  summaryDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.2)",
    marginVertical: 6,
  },

  grandTotalLabel: {
    color: colors.onHeader,
    fontSize: 12,
    marginTop: 9,
  },

  grandTotalValue: {
    color: colors.onPrimary,
    fontSize: 27,
    fontWeight: "700",
    marginTop: 5,
  },

  summaryNote: {
    color: colors.textTertiary,
    fontSize: 11,
    marginTop: 5,
  },

  saveButton: {
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    paddingVertical: 16,
    borderRadius: 8,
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
  },
});
