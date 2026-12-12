import { router, useFocusEffect } from "expo-router";
import {
  ArrowLeft,
  Camera,
  Check,
  ShoppingCart,
  Trash2,
} from "lucide-react-native";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getScannedInventoryId } from "@/services/barcode-scan-result";

import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";

import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { getShop } from "@/database/database";

import {
  addLocalCustomer,
  getLocalCustomers,
  type LocalCustomer,
} from "@/services/customer-local";

import {
  getAvailableSaleInventory,
  type NewSaleInventoryItem,
} from "@/services/new-sale-local";

import { saveOfflineSale } from "@/services/sale-local";

import FurnitureSelector from "@/components/sales/FurnitureSelector";

import CustomerSection, {
  CustomerFormData,
} from "@/components/sales/CustomerSection";

import { getLocalWarrantyPolicies } from "@/services/warranty-policy-local";

import type { WarrantyPolicy } from "@/services/warranty-policy";

import { useToast } from "@/components/ui/ToastProvider";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";
import { canUseAppOffline } from "@/services/subscription";

type PaymentMethod = "cash" | "bank_transfer" | "easypaisa" | "jazzcash";

type SelectedItem = NewSaleInventoryItem & {
  salePrice: string;
};

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "bank_transfer", label: "Bank" },
  { value: "easypaisa", label: "Easypaisa" },
  { value: "jazzcash", label: "JazzCash" },
];

function toPaisa(value: string): number {
  const amount = Number(value);

  if (!Number.isFinite(amount) || amount < 0) {
    return 0;
  }

  return Math.round(amount * 100);
}

/** Whole rupees when there are no paisa, otherwise two decimals. */
function formatAmount(paisa: number): string {
  const rupees = paisa / 100;
  const hasFraction = Math.round(rupees * 100) % 100 !== 0;

  return `Rs. ${rupees.toLocaleString("en-PK", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function isPriceInvalid(value: string): boolean {
  const price = Number(value);
  return !Number.isFinite(price) || price <= 0;
}

/* ------------------------------------------------------------------ */
/* Small shared building blocks                                        */
/* ------------------------------------------------------------------ */

function Card({
  title,
  right,
  children,
}: {
  title: string;
  right?: string;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const s = useMemo(() => createS(colors), [colors]);

  return (
    <View
      style={[
        s.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={s.cardHeading}>
        <Text style={[s.cardTitle, { color: colors.text }]}>{title}</Text>
        {right ? (
          <Text style={[s.cardRight, { color: colors.textSecondary }]}>
            {right}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Field({
  label,
  invalid,
  labelRight,
  style,
  ...props
}: TextInputProps & {
  label: string;
  invalid?: boolean;
  labelRight?: ReactNode;
}) {
  const { colors } = useTheme();
  const s = useMemo(() => createS(colors), [colors]);

  return (
    <View style={s.field}>
      <View style={s.labelRow}>
        <Text style={[s.label, { color: colors.textSecondary }]}>{label}</Text>
        {labelRight}
      </View>

      <TextInput
        {...props}
        placeholderTextColor={colors.textSecondary}
        style={[
          s.input,
          props.multiline && s.notesInput,
          {
            backgroundColor: colors.inputBackground,
            borderColor: invalid ? colors.danger : colors.border,
            color: colors.text,
          },
          style,
        ]}
      />
    </View>
  );
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const s = useMemo(() => createS(colors), [colors]);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[
        s.chip,
        {
          borderColor: selected ? colors.primary : colors.border,
          backgroundColor: selected ? colors.surfaceSecondary : colors.surface,
        },
      ]}
    >
      <Text
        style={[
          s.chipText,
          { color: selected ? colors.primary : colors.textSecondary },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function SummaryRow({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) {
  const { colors } = useTheme();
  const s = useMemo(() => createS(colors), [colors]);

  return (
    <View style={s.summaryRow}>
      <Text style={[s.summaryLabel, { color: colors.textSecondary }]}>
        {label}
      </Text>
      <Text style={[s.summaryValue, { color: valueColor ?? colors.text }]}>
        {value}
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

export default function NewSaleScreen() {
  const { colors } = useTheme();
  const s = useMemo(() => createS(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();

  const [shopId, setShopId] = useState<number | null>(null);

  const [inventory, setInventory] = useState<NewSaleInventoryItem[]>([]);
  const [customers, setCustomers] = useState<LocalCustomer[]>([]);
  const [selectedItems, setSelectedItems] = useState<SelectedItem[]>([]);

  const [discount, setDiscount] = useState("");
  const [tax, setTax] = useState("");
  const [paidAmount, setPaidAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");

  const [referenceNumber, setReferenceNumber] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [notes, setNotes] = useState("");

  // Warranty
  const [warrantyPolicies, setWarrantyPolicies] = useState<WarrantyPolicy[]>(
    [],
  );
  const [selectedWarrantyPolicyId, setSelectedWarrantyPolicyId] = useState<
    string | null
  >(null);
  const [warrantyDetails, setWarrantyDetails] = useState("");

  const activePolicies = warrantyPolicies.filter((policy) => policy.is_active);
  const selectedWarrantyPolicy =
    warrantyPolicies.find((policy) => policy.id === selectedWarrantyPolicyId) ||
    null;

  const [showCostDetails, setShowCostDetails] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false); // shows red price fields

  const [customerData, setCustomerData] = useState<CustomerFormData>({
    customerMode: "new",
    selectedCustomer: null,
    customerName: "",
    customerPhone: "",
    customerEmail: "",
    customerAddress: "",
  });

  // Refs let the scanner effect and the save button read fresh values
  // without re-running every time something changes.
  const inventoryRef = useRef(inventory);
  const selectedRef = useRef(selectedItems);
  const showToastRef = useRef(showToast);
  const savingRef = useRef(false);
  const createdCustomerRef = useRef<{ key: string; id: string } | null>(null);

  inventoryRef.current = inventory;
  selectedRef.current = selectedItems;
  showToastRef.current = showToast;

  // Handle the barcode scanner result. Stable callback: it runs when the
  // screen gains focus (coming back from the scanner), not on every change.
  useFocusEffect(
    useCallback(() => {
      const scannedId = getScannedInventoryId();

      if (!scannedId) return;

      const scannedItem = inventoryRef.current.find(
        (item) => item.id === scannedId,
      );

      if (!scannedItem) {
        showToastRef.current(
          "This item is not available for sale. It may already be sold or inactive.",
          "warning",
        );
        return;
      }

      if (selectedRef.current.some((item) => item.id === scannedId)) {
        showToastRef.current(
          `${scannedItem.model_number} is already in this sale.`,
          "warning",
        );
        return;
      }

      setSelectedItems((previous) =>
        previous.some((item) => item.id === scannedId)
          ? previous
          : [...previous, { ...scannedItem, salePrice: "" }],
      );
    }, []),
  );

  // Load local shop, customers and available furniture.
  useEffect(() => {
    loadSaleData();
  }, []);

  const groupedSelectedItems = useMemo(() => {
    const groups = new Map<string, SelectedItem[]>();

    selectedItems.forEach((item) => {
      const existing = groups.get(item.product_id) || [];
      existing.push(item);
      groups.set(item.product_id, existing);
    });

    return Array.from(groups.values());
  }, [selectedItems]);

  function loadSaleData() {
    try {
      setLoading(true);

      const shop = getShop();

      if (!shop) {
        throw new Error("No shop is registered on this device.");
      }

      setShopId(shop.id);
      setCustomers(getLocalCustomers(shop.id));
      setWarrantyPolicies(getLocalWarrantyPolicies(shop.id));
      setInventory(getAvailableSaleInventory(shop.id));
    } catch (error) {
      console.error("Load new sale data:", error);

      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Unable to load sale data.",
      );
    } finally {
      setLoading(false);
    }
  }

  // Add selected furniture items.
  function addItems(items: NewSaleInventoryItem[]) {
    setSelectedItems((previous) => {
      const existingIds = new Set(previous.map((item) => item.id));

      const newItems: SelectedItem[] = items
        .filter((item) => !existingIds.has(item.id))
        .map((item) => ({ ...item, salePrice: "" }));

      return [...previous, ...newItems];
    });
  }

  // Remove all units belonging to the same product.
  function removeGroup(productId: string) {
    setSelectedItems((previous) =>
      previous.filter((item) => item.product_id !== productId),
    );
  }

  // Apply the same selling price to all units of the same product.
  function updateGroupPrice(productId: string, value: string) {
    setSelectedItems((previous) =>
      previous.map((item) =>
        item.product_id === productId ? { ...item, salePrice: value } : item,
      ),
    );
  }

  // Confirm before throwing away a sale that has items in it.
  function handleBack() {
    if (selectedItems.length === 0 || saving) {
      router.back();
      return;
    }

    Alert.alert(
      "Discard this sale?",
      "The items and details you entered will be lost.",
      [
        { text: "Keep editing", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: () => router.back(),
        },
      ],
    );
  }

  // Bill calculations.
  const subtotalPaisa = selectedItems.reduce(
    (total, item) => total + toPaisa(item.salePrice),
    0,
  );

  const discountPaisa = toPaisa(discount);
  const taxPaisa = toPaisa(tax);

  const totalPaisa = Math.max(0, subtotalPaisa - discountPaisa + taxPaisa);
  const paidPaisa = toPaisa(paidAmount);
  const remainingPaisa = Math.max(0, totalPaisa - paidPaisa);

  const totalCostPaisa = selectedItems.reduce(
    (total, item) => total + item.cost_price_paisa,
    0,
  );

  // Tax is collected for the government, so it is not profit.
  const expectedProfitPaisa = subtotalPaisa - discountPaisa - totalCostPaisa;

  function payInFull() {
    setPaidAmount(String(Number((totalPaisa / 100).toFixed(2))));
  }

  function validateSale(): string | null {
    if (selectedItems.length === 0) {
      return "Please add at least one furniture item.";
    }

    for (const item of selectedItems) {
      if (isPriceInvalid(item.salePrice)) {
        return `Enter a valid selling price for ${item.model_number}.`;
      }
    }

    if (discountPaisa > subtotalPaisa) {
      return "Discount cannot be greater than subtotal.";
    }

    if (paidPaisa > totalPaisa) {
      return "Paid amount cannot be greater than total.";
    }

    const phone = customerData.customerPhone.trim();

    if (phone && !/^(03\d{9}|\+923\d{9}|923\d{9})$/.test(phone)) {
      return "Enter a valid Pakistani mobile number.";
    }

    return null;
  }

  // Save sale locally. It will sync when internet is available.
  function handleSaveSale() {
    if (savingRef.current) return;

    // Check subscription before creating any local records.
    if (!canUseAppOffline()) {
      Alert.alert(
        "Subscription Access Restricted",
        "Your subscription has expired or could not be verified. Please connect to the internet and check your subscription or renew your plan.",
        [{ text: "OK" }],
      );
      return;
    }

    setAttempted(true);

    const validationError = validateSale();

    if (validationError) {
      Alert.alert("Check sale details", validationError);
      return;
    }

    if (shopId === null) {
      Alert.alert("Error", "Shop not found.");
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      let customerId: string | null = customerData.selectedCustomer?.id || null;

      if (
        customerData.customerMode === "new" &&
        customerData.customerName.trim()
      ) {
        // If a previous attempt created this customer but the sale failed,
        // reuse it instead of creating a duplicate on retry.
        const key = `${customerData.customerName.trim()}|${customerData.customerPhone.trim()}`;

        if (createdCustomerRef.current?.key === key) {
          customerId = createdCustomerRef.current.id;
        } else {
          const customer = addLocalCustomer(shopId, {
            name: customerData.customerName,
            phone: customerData.customerPhone,
            email: customerData.customerEmail,
            address: customerData.customerAddress,
          });

          customerId = customer.id;
          createdCustomerRef.current = { key, id: customer.id };
        }
      }

      const warrantySnapshot = selectedWarrantyPolicy
        ? [
            `Warranty: ${selectedWarrantyPolicy.name}`,
            selectedWarrantyPolicy.duration_value !== null
              ? `Duration: ${selectedWarrantyPolicy.duration_value} ${selectedWarrantyPolicy.duration_unit}`
              : "",
            selectedWarrantyPolicy.coverage
              ? `Coverage: ${selectedWarrantyPolicy.coverage}`
              : "",
            selectedWarrantyPolicy.exclusions
              ? `Exclusions: ${selectedWarrantyPolicy.exclusions}`
              : "",
            selectedWarrantyPolicy.terms
              ? `Terms and Conditions: ${selectedWarrantyPolicy.terms}`
              : "",
          ]
            .filter(Boolean)
            .join("\n")
        : "Warranty: No Warranty";

      const finalSaleNotes = [
        notes.trim(),
        warrantySnapshot,
        warrantyDetails.trim()
          ? `Additional Warranty Details: ${warrantyDetails.trim()}`
          : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      const result = saveOfflineSale({
        customerId,
        customerName: customerData.customerName.trim() || "Walk-in Customer",
        customerPhone: customerData.customerPhone,
        customerEmail: customerData.customerEmail,
        customerAddress: customerData.customerAddress,

        items: selectedItems.map((item) => ({
          inventoryItemId: item.id,
          unitSalePricePaisa: toPaisa(item.salePrice),
        })),

        discountPaisa,
        taxPaisa,

        paymentAmountPaisa: paidPaisa,
        paymentMethod,
        referenceNumber,
        paymentNotes,

        notes: finalSaleNotes,
      });

      createdCustomerRef.current = null;

      Alert.alert(
        "Sale saved successfully",
        `Sale: ${result.saleNumber}\n\n` +
          `Total: ${formatAmount(result.totalAmountPaisa)}\n` +
          `Paid: ${formatAmount(result.paidAmountPaisa)}\n` +
          `Remaining: ${formatAmount(result.remainingBalancePaisa)}\n\n` +
          "Saved offline. It will sync when internet is available.",
        [{ text: "OK", onPress: () => router.back() }],
      );
    } catch (error) {
      console.error("Save offline sale error:", error);

      Alert.alert(
        "Sale not saved",
        error instanceof Error
          ? error.message
          : "Something went wrong while saving the sale.",
      );

      try {
        if (shopId !== null) {
          setInventory(getAvailableSaleInventory(shopId));
        }
      } catch (refreshError) {
        console.error("Refresh inventory error:", refreshError);
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const saveDisabled = saving || loading || selectedItems.length === 0;

  return (
    <SafeAreaView
      style={[s.container, { backgroundColor: colors.background }]}
      edges={["top", "left", "right"]}
    >
      {/* Header */}
      <View
        style={[
          s.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}
      >
        <Pressable
          style={[s.backButton, { backgroundColor: colors.background }]}
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={8}
        >
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>

        <View style={s.headerText}>
          <Text style={[s.title, { color: colors.text }]}>New Sale</Text>
          <Text style={[s.subtitle, { color: colors.textSecondary }]}>
            Create a customer bill
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={s.flex}
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === "ios" ? "interactive" : "on-drag"
          }
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Customer */}
          <CustomerSection
            customers={customers}
            value={customerData}
            onChange={setCustomerData}
          />

          {/* 2. Add furniture */}
          <FurnitureSelector
            inventory={inventory}
            selectedItemIds={selectedItems.map((item) => item.id)}
            loading={loading}
            onAddItems={addItems}
          />

          <Pressable
            style={({ pressed }) => [
              s.scanButton,
              { borderColor: colors.primary },
              pressed && { opacity: 0.7 },
            ]}
            onPress={() =>
              router.push({
                pathname: "/barcode-scanner",
                params: { source: "new-sale" },
              })
            }
            accessibilityRole="button"
            accessibilityLabel="Scan barcode"
          >
            <Camera size={20} color={colors.primary} />
            <Text style={[s.scanButtonText, { color: colors.primary }]}>
              Scan Barcode
            </Text>
          </Pressable>

          {/* 3. Sale items */}

          <Card
            title="Sale Items"
            right={`${selectedItems.length} ${
              selectedItems.length === 1 ? "unit" : "units"
            } · ${groupedSelectedItems.length} ${
              groupedSelectedItems.length === 1 ? "product" : "products"
            }`}
          >
            {groupedSelectedItems.length === 0 ? (
              <View
                style={[s.emptyCart, { backgroundColor: colors.background }]}
              >
                <ShoppingCart size={28} color={colors.textSecondary} />
                <Text style={[s.emptyText, { color: colors.textSecondary }]}>
                  No furniture added yet.{"\n"}
                  Pick items above or scan a barcode.
                </Text>
              </View>
            ) : (
              groupedSelectedItems.map((group) => {
                const item = group[0];
                const quantity = group.length;

                // Total selling amount for all units in this product group.
                const lineTotal = group.reduce(
                  (total, unit) => total + toPaisa(unit.salePrice),
                  0,
                );

                // Actual purchase cost of all selected units.
                // Each unit can have a different cost.
                const groupCostPaisa = group.reduce(
                  (total, unit) => total + unit.cost_price_paisa,
                  0,
                );

                // Average actual cost per unit, rounded to the nearest paisa.
                const averageCostPaisa = Math.round(groupCostPaisa / quantity);

                // Expected profit for this product group.
                const groupProfitPaisa = lineTotal - groupCostPaisa;

                return (
                  <View
                    key={item.product_id}
                    style={[
                      s.selectedCard,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    {/* Product heading */}
                    <View style={s.selectedTop}>
                      <View style={s.flex}>
                        <Text style={[s.productName, { color: colors.text }]}>
                          {item.product_name}
                        </Text>

                        <View
                          style={[
                            s.quantityBadge,
                            { backgroundColor: colors.surfaceSecondary },
                          ]}
                        >
                          <Text
                            style={[s.quantityText, { color: colors.primary }]}
                          >
                            Quantity: {quantity}
                          </Text>
                        </View>

                        <Text
                          style={[
                            s.productDetails,
                            { color: colors.textSecondary },
                          ]}
                        >
                          Models:{" "}
                          {group.map((unit) => unit.model_number).join(", ")}
                        </Text>
                      </View>

                      <Pressable
                        onPress={() => removeGroup(item.product_id)}
                        style={s.removeButton}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${item.product_name}`}
                      >
                        <Trash2 size={18} color={colors.danger} />
                        <Text style={s.removeText}>Remove</Text>
                      </Pressable>
                    </View>

                    {/* Selling price */}
                    <Field
                      label="Selling price per unit (Rs.)"
                      placeholder="Enter selling price"
                      keyboardType="decimal-pad"
                      value={item.salePrice}
                      invalid={attempted && isPriceInvalid(item.salePrice)}
                      onChangeText={(value) =>
                        updateGroupPrice(item.product_id, value)
                      }
                    />
                    {showCostDetails && (
                      <SummaryRow
                        label={`Actual cost per product`}
                        value={formatAmount(averageCostPaisa)}
                      />
                    )}

                    {/* Product totals */}
                    <View
                      style={[
                        s.productTotals,
                        { borderTopColor: colors.border },
                      ]}
                    >
                      {showCostDetails && (
                        <>
                          <SummaryRow
                            label="Actual total cost"
                            value={formatAmount(groupCostPaisa)}
                          />

                          <View
                            style={[
                              s.profitRow,
                              { backgroundColor: colors.surfaceSecondary },
                            ]}
                          >
                            <Text
                              style={[
                                s.profitLabel,
                                { color: colors.textSecondary },
                              ]}
                            >
                              Expected product profit
                            </Text>

                            <Text
                              style={[
                                s.profitValue,
                                {
                                  color:
                                    groupProfitPaisa >= 0
                                      ? colors.success
                                      : colors.danger,
                                },
                              ]}
                            >
                              {formatAmount(groupProfitPaisa)}
                            </Text>
                          </View>
                        </>
                      )}
                    </View>
                  </View>
                );
              })
            )}
          </Card>

          {/* 4. Bill summary */}
          <Card title="Bill Summary">
            <SummaryRow label="Subtotal" value={formatAmount(subtotalPaisa)} />

            <View style={s.twoColumns}>
              <View style={s.flex}>
                <Field
                  label="Discount (Rs.)"
                  placeholder="0"
                  keyboardType="decimal-pad"
                  value={discount}
                  onChangeText={setDiscount}
                  selectTextOnFocus
                />
              </View>
              <View style={s.flex}>
                <Field
                  label="Tax (Rs.)"
                  placeholder="0"
                  keyboardType="decimal-pad"
                  value={tax}
                  onChangeText={setTax}
                  selectTextOnFocus
                />
              </View>
            </View>

            <View style={[s.totalRow, { borderTopColor: colors.border }]}>
              <Text style={[s.totalLabel, { color: colors.text }]}>Total</Text>
              <Text style={[s.totalValue, { color: colors.primary }]}>
                {formatAmount(totalPaisa)}
              </Text>
            </View>

            <Pressable
              style={[
                s.costToggle,
                {
                  backgroundColor: colors.background,
                  borderWidth: 1,
                  borderColor: colors.border,
                },
              ]}
              onPress={() => setShowCostDetails((value) => !value)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showCostDetails }}
            >
              <Text style={[s.costToggleText, { color: colors.primary }]}>
                {showCostDetails
                  ? "Hide cost and profit details"
                  : "Show cost and profit details"}
              </Text>
            </Pressable>

            {showCostDetails && (
              <View style={[s.costDetails, { borderTopColor: colors.border }]}>
                <SummaryRow
                  label="Total landed cost"
                  value={formatAmount(totalCostPaisa)}
                />
                <SummaryRow
                  label="Expected profit (before tax)"
                  value={formatAmount(expectedProfitPaisa)}
                  valueColor={
                    expectedProfitPaisa >= 0 ? colors.success : colors.danger
                  }
                />
              </View>
            )}
          </Card>

          {/* 5. Payment */}
          <Card title="Payment Details">
            <Field
              label="Amount received (Rs.)"
              placeholder="0"
              keyboardType="decimal-pad"
              value={paidAmount}
              onChangeText={setPaidAmount}
              selectTextOnFocus
              labelRight={
                <Pressable
                  onPress={payInFull}
                  disabled={totalPaisa === 0}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Fill the full amount"
                >
                  <Text
                    style={[
                      s.linkText,
                      { color: colors.primary },
                      totalPaisa === 0 && { opacity: 0.4 },
                    ]}
                  >
                    Pay in full
                  </Text>
                </Pressable>
              }
            />

            <Text
              style={[s.label, s.chipsLabel, { color: colors.textSecondary }]}
            >
              Payment method
            </Text>
            <View style={s.chips}>
              {PAYMENT_METHODS.map((method) => (
                <Chip
                  key={method.value}
                  label={method.label}
                  selected={paymentMethod === method.value}
                  onPress={() => setPaymentMethod(method.value)}
                />
              ))}
            </View>

            {paymentMethod !== "cash" && (
              <Field
                label="Reference number"
                placeholder="Optional transaction reference"
                value={referenceNumber}
                onChangeText={setReferenceNumber}
              />
            )}

            <Field
              label="Payment notes"
              placeholder="Optional payment notes"
              value={paymentNotes}
              onChangeText={setPaymentNotes}
            />
          </Card>

          {/* 6. Warranty */}
          <Card title="Warranty Information">
            <Text
              style={[s.label, s.chipsLabel, { color: colors.textSecondary }]}
            >
              Warranty policy
            </Text>

            <View style={s.chips}>
              <Chip
                label="No Warranty"
                selected={selectedWarrantyPolicyId === null}
                onPress={() => setSelectedWarrantyPolicyId(null)}
              />

              {activePolicies.map((policy) => (
                <Chip
                  key={policy.id}
                  label={policy.name}
                  selected={selectedWarrantyPolicyId === policy.id}
                  onPress={() => setSelectedWarrantyPolicyId(policy.id)}
                />
              ))}
            </View>

            {activePolicies.length === 0 && (
              <Text style={[s.helpText, { color: colors.textSecondary }]}>
                No saved warranty policies found. You can create policies in
                Shop Profile → Warranty Settings and sync them to this device.
              </Text>
            )}

            {selectedWarrantyPolicy && (
              <View style={[s.costDetails, { borderTopColor: colors.border }]}>
                <Text style={[s.policyTitle, { color: colors.text }]}>
                  {selectedWarrantyPolicy.name}
                </Text>

                {selectedWarrantyPolicy.duration_value !== null && (
                  <Text style={[s.helpText, { color: colors.textSecondary }]}>
                    Duration: {selectedWarrantyPolicy.duration_value}{" "}
                    {selectedWarrantyPolicy.duration_unit}
                  </Text>
                )}

                {(
                  [
                    ["Coverage", selectedWarrantyPolicy.coverage],
                    ["Exclusions", selectedWarrantyPolicy.exclusions],
                    ["Terms and Conditions", selectedWarrantyPolicy.terms],
                  ] as [string, string | null | undefined][]
                )
                  .filter(([, text]) => !!text)
                  .map(([heading, text]) => (
                    <View key={heading}>
                      <Text style={[s.policyHeading, { color: colors.text }]}>
                        {heading}
                      </Text>
                      <Text
                        style={[s.helpText, { color: colors.textSecondary }]}
                      >
                        {text}
                      </Text>
                    </View>
                  ))}
              </View>
            )}

            <Field
              label="Additional warranty details"
              placeholder="Optional additional warranty details..."
              multiline
              textAlignVertical="top"
              value={warrantyDetails}
              onChangeText={setWarrantyDetails}
            />
          </Card>

          {/* 7. Notes */}
          <Card title="Sale Notes">
            <TextInput
              style={[
                s.input,
                s.notesInput,
                {
                  backgroundColor: colors.inputBackground,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              placeholder="Optional sale notes..."
              placeholderTextColor={colors.textSecondary}
              multiline
              textAlignVertical="top"
              value={notes}
              onChangeText={setNotes}
            />
          </Card>
        </ScrollView>

        {/* Fixed save footer */}
        <View
          style={[
            s.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 10),
            },
          ]}
        >
          <View style={s.footerSummary}>
            <View style={s.footerColumn}>
              <Text style={[s.summaryLabel, { color: colors.textSecondary }]}>
                Paid
              </Text>
              <Text style={[s.footerValue, { color: colors.success }]}>
                {formatAmount(paidPaisa)}
              </Text>
            </View>

            <View style={[s.footerColumn, s.footerRight]}>
              <Text style={[s.summaryLabel, { color: colors.textSecondary }]}>
                Remaining balance
              </Text>
              <Text
                style={[
                  s.footerValue,
                  {
                    color:
                      remainingPaisa > 0 ? colors.danger : colors.textSecondary,
                  },
                ]}
              >
                {formatAmount(remainingPaisa)}
              </Text>
            </View>
          </View>

          <Pressable
            style={[
              s.saveButton,
              { backgroundColor: colors.primary },
              saveDisabled && s.disabledButton,
            ]}
            onPress={handleSaveSale}
            disabled={saveDisabled}
            accessibilityRole="button"
            accessibilityState={{ disabled: saveDisabled }}
          >
            {saving ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <>
                <Check size={20} color={colors.onPrimary} />
                <Text style={s.saveButtonText}>
                  Save Sale · {formatAmount(totalPaisa)}
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/* Layout-only styles; colours are applied inline so the theme still works. */
const createS = (colors: ThemeColors) =>
  StyleSheet.create({
    costInfoBox: {
      marginTop: 12,
      padding: 11,
      borderRadius: 8,
      borderWidth: 1,
      gap: 10,
    },
    costInfoRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 10,
    },
    costInfoLabel: {
      fontSize: 11,
      flex: 1,
    },
    costInfoValue: {
      fontSize: 12,
      fontWeight: "600",
    },
    productTotals: {
      marginTop: 14,
      paddingTop: 8,
      borderTopWidth: 1,
    },
    profitRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: 11,
      borderRadius: 8,
      marginTop: 6,
    },
    profitLabel: {
      fontSize: 12,
      fontWeight: "600",
    },
    profitValue: {
      fontSize: 14,
      fontWeight: "700",
    },

    container: { flex: 1 },
    flex: { flex: 1 },
    content: { padding: 16, paddingBottom: 30, gap: 16 },

    /* Header */
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 18,
      paddingVertical: 14,
      borderBottomWidth: 1,
    },
    backButton: {
      width: 42,
      height: 42,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    headerText: { marginLeft: 12 },
    title: { fontSize: 21, fontWeight: "600" },
    subtitle: { fontSize: 12, marginTop: 3 },

    /* Cards */
    card: { borderRadius: 10, padding: 16, borderWidth: 1 },
    cardHeading: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 6,
    },
    cardTitle: { fontSize: 17, fontWeight: "600" },
    cardRight: { fontSize: 12 },

    /* Fields */
    field: { marginTop: 12 },
    labelRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 7,
    },
    label: { fontSize: 12, fontWeight: "600" },
    linkText: { fontSize: 12, fontWeight: "600" },
    input: {
      height: 46,
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 12,
      fontSize: 14,
    },
    notesInput: { height: 90, paddingTop: 12 },
    twoColumns: { flexDirection: "row", gap: 12 },

    /* Chips */
    chipsLabel: { marginTop: 14, marginBottom: 0 },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
    chip: {
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    chipText: { fontSize: 12, fontWeight: "600" },

    /* Scan */
    scanButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 10,
      padding: 13,
      borderRadius: 8,
      borderWidth: 1.5,
      borderStyle: "dashed",
    },
    scanButtonText: { fontSize: 15, fontWeight: "600" },

    /* Selected items */
    selectedCard: {
      borderWidth: 1,
      borderRadius: 8,
      padding: 12,
      marginTop: 10,
    },
    selectedTop: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
    productName: { fontSize: 14, fontWeight: "600" },
    productDetails: { fontSize: 11, marginTop: 6 },
    quantityBadge: {
      alignSelf: "flex-start",
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 7,
      marginTop: 6,
    },
    quantityText: { fontSize: 11, fontWeight: "600" },
    removeButton: { padding: 6, alignItems: "center" },
    removeText: {
      fontSize: 10,
      color: colors.danger,
      fontWeight: "600",
      marginTop: 3,
    },
    emptyCart: {
      alignItems: "center",
      paddingVertical: 24,
      paddingHorizontal: 16,
      borderRadius: 8,
      marginTop: 8,
      gap: 10,
    },
    emptyText: { fontSize: 13, textAlign: "center", lineHeight: 20 },

    /* Summary */
    summaryRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginVertical: 7,
    },
    summaryLabel: { fontSize: 13 },
    summaryValue: { fontSize: 13, fontWeight: "600" },
    totalRow: {
      borderTopWidth: 1,
      marginTop: 16,
      paddingTop: 14,
      flexDirection: "row",
      justifyContent: "space-between",
    },
    totalLabel: { fontSize: 16, fontWeight: "600" },
    totalValue: { fontSize: 18, fontWeight: "600" },
    costToggle: {
      marginTop: 15,
      paddingVertical: 10,
      alignItems: "center",
      borderRadius: 8,
    },
    costToggleText: { fontSize: 13, fontWeight: "600" },
    costDetails: { marginTop: 10, paddingTop: 8, borderTopWidth: 1 },

    /* Warranty text */
    policyTitle: { fontSize: 13, fontWeight: "600", marginTop: 4 },
    policyHeading: { fontSize: 13, fontWeight: "600", marginTop: 12 },
    helpText: { fontSize: 12, lineHeight: 19, marginTop: 6 },

    /* Footer */
    footer: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1 },
    footerSummary: { flexDirection: "row", marginBottom: 12 },
    footerColumn: { flex: 1 },
    footerRight: { alignItems: "flex-end" },
    footerValue: { fontSize: 15, fontWeight: "600", marginTop: 3 },
    saveButton: {
      borderRadius: 8,
      minHeight: 50,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 9,
    },
    saveButtonText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: "600",
    },
    disabledButton: { opacity: 0.55 },
  });
