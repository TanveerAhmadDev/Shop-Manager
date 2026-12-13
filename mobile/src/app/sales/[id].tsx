import { useCallback, useMemo, useState } from "react";
import { useLocalSearchParams, router, useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  AlertCircle,
  ArrowLeft,
  FileText,
  Info,
  Phone,
  RotateCcw,
  User,
} from "lucide-react-native";

import {
  getSaleDetails,
  type CompleteSaleDetails,
} from "@/services/sale-details-local";
import { useTheme } from "@/theme/ThemeContext";

type ThemeColors = ReturnType<typeof useTheme>["colors"];
type Styles = ReturnType<typeof createStyles>;

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const formatAmount = (paisa: number) =>
  `Rs. ${(Number(paisa || 0) / 100).toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (date: string) => {
  if (!date) return "-";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;

  return parsed.toLocaleString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

/** "bank_transfer" -> "Bank transfer" */
const humanize = (value: string) => {
  const text = value.replace(/_/g, " ").trim().toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const elevation = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  android: { elevation: 1 },
  default: {},
});

/* -------------------------------------------------------------------------- */
/*  Screen                                                                     */
/* -------------------------------------------------------------------------- */

export default function SaleDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [details, setDetails] = useState<CompleteSaleDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDetails = useCallback(() => {
    try {
      setError("");

      if (!id) {
        throw new Error("Sale ID is missing.");
      }

      const result = getSaleDetails(id);

      if (!result) {
        throw new Error("Sale not found.");
      }

      setDetails(result);
    } catch (err) {
      console.error("Load sale details error:", err);
      setError(
        err instanceof Error ? err.message : "Unable to load sale details.",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadDetails();
    }, [loadDetails]),
  );

  const TopBar = (
    <View style={styles.topBar}>
      <Pressable
        style={styles.backButton}
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel="Go back"
        hitSlop={8}
      >
        <ArrowLeft size={20} color={colors.primary} />
      </Pressable>
      <Text style={styles.topTitle} accessibilityRole="header">
        Sale details
      </Text>
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView edges={["top"]} style={styles.container}>
        {TopBar}
        <ActivityIndicator
          size="large"
          color={colors.primary}
          style={styles.loader}
        />
      </SafeAreaView>
    );
  }

  if (error || !details) {
    return (
      <SafeAreaView edges={["top"]} style={styles.container}>
        {TopBar}
        <View style={styles.errorWrap} accessibilityRole="alert">
          <View
            style={[styles.stateIcon, { backgroundColor: colors.dangerSoft }]}
          >
            <AlertCircle size={26} color={colors.danger} />
          </View>
          <Text style={styles.errorTitle}>Couldn't open this sale</Text>
          <Text style={styles.errorText}>
            {error || "Sale details are not available."}
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
          >
            <Text style={styles.primaryButtonText}>Back to sales</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const { sale, items, payments } = details;

  // Return calculations (all amounts are stored in paisa).
  const returnedSaleAmountPaisa = Number(sale.returned_sale_amount_paisa || 0);
  const returnedDiscountPaisa = Number(sale.returned_discount_paisa || 0);

  // Actual value of returned items after their allocated discount.
  const netReturnedValuePaisa = Math.max(
    0,
    returnedSaleAmountPaisa - returnedDiscountPaisa,
  );

  // Original sale amount adjusted for completed returns.
  const netSaleAmountPaisa = Math.max(
    0,
    sale.total_amount_paisa - netReturnedValuePaisa,
  );

  // Show return information only when a completed return has a value.
  const hasCompletedReturn = returnedSaleAmountPaisa > 0;

  const returnStatusLabel =
    sale.return_status === "fully_returned"
      ? "Fully returned"
      : "Partially returned";

  const groupedItems = items.reduce<
    {
      key: string;
      productName: string;
      modelNumbers: string[];
      quantity: number;
      unitPricePaisa: number;
      lineTotalPaisa: number;
      totalCostPaisa: number;
    }[]
  >((groups, item) => {
    const key = `${item.product_name}-${item.unit_sale_price_paisa}`;
    const existing = groups.find((group) => group.key === key);

    if (existing) {
      existing.quantity += item.quantity;
      existing.modelNumbers.push(item.model_number || "-");
      existing.lineTotalPaisa += item.unit_sale_price_paisa * item.quantity;
      existing.totalCostPaisa += item.unit_cost_price_paisa * item.quantity;
    } else {
      groups.push({
        key,
        productName: item.product_name,
        modelNumbers: [item.model_number || "-"],
        quantity: item.quantity,
        unitPricePaisa: item.unit_sale_price_paisa,
        lineTotalPaisa: item.unit_sale_price_paisa * item.quantity,
        totalCostPaisa: item.unit_cost_price_paisa * item.quantity,
      });
    }

    return groups;
  }, []);

  const isPending = sale.sync_status === "pending";
  const returnDisabled = sale.sync_status !== "synced" || !sale.cloud_id;

  const total = Number(sale.total_amount_paisa || 0);
  const paid = Number(sale.paid_amount_paisa || 0);
  const remaining = Number(sale.remaining_balance_paisa || 0);
  const ratio = total > 0 ? Math.min(1, Math.max(0, paid / total)) : 0;
  const hasDue = remaining > 0;

  const profit = Number(sale.actual_profit_paisa || 0);

  return (
    <SafeAreaView edges={["top"]} style={styles.container}>
      {TopBar}

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Overview */}
        <View style={[styles.card, styles.overview]}>
          <View style={styles.rowBetween}>
            <View style={styles.flexShrink}>
              <Text style={styles.saleNumber} numberOfLines={1}>
                {sale.sale_number}
              </Text>
              <Text style={styles.caption}>{formatDate(sale.sale_date)}</Text>
            </View>

            <View
              style={[
                styles.badge,
                {
                  backgroundColor: isPending
                    ? colors.warningSoft
                    : colors.successSoft,
                },
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  { color: isPending ? colors.warning : colors.success },
                ]}
              >
                {isPending ? "Pending sync" : "Synced"}
              </Text>
            </View>
          </View>

          {sale.local_sale_number &&
          sale.local_sale_number !== sale.sale_number ? (
            <Text style={styles.caption}>
              Offline reference: {sale.local_sale_number}
            </Text>
          ) : null}

          <View style={styles.badgeRow}>
            <View
              style={[styles.badge, { backgroundColor: colors.iconBackground }]}
            >
              <Text style={[styles.badgeText, { color: colors.primary }]}>
                {humanize(sale.status || "Completed")}
              </Text>
            </View>

            {hasCompletedReturn ? (
              <View
                style={[styles.badge, { backgroundColor: colors.warningSoft }]}
              >
                <Text style={[styles.badgeText, { color: colors.warning }]}>
                  {returnStatusLabel}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.divider} />

          <Text style={styles.caption}>Total amount</Text>
          <Text
            style={styles.totalValue}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatAmount(total)}
          </Text>

          <View
            style={styles.progressTrack}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View
              style={[
                styles.progressFill,
                {
                  width: `${ratio * 100}%`,
                  backgroundColor: hasDue ? colors.warning : colors.success,
                },
              ]}
            />
          </View>

          <View style={styles.paidDueRow}>
            <View>
              <Text style={styles.caption}>Paid</Text>
              <Text style={[styles.amountStrong, { color: colors.success }]}>
                {formatAmount(paid)}
              </Text>
            </View>
            <View style={styles.alignEnd}>
              <Text style={styles.caption}>Remaining</Text>
              <Text
                style={[
                  styles.amountStrong,
                  { color: hasDue ? colors.danger : colors.textSecondary },
                ]}
              >
                {formatAmount(remaining)}
              </Text>
            </View>
          </View>
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <Pressable
            style={({ pressed }) => [
              styles.primaryButton,
              styles.actionButton,
              pressed && styles.pressed,
            ]}
            onPress={() =>
              router.push({
                pathname: "/sales/[id]/invoice",
                params: { id },
              })
            }
            accessibilityRole="button"
          >
            <FileText size={18} color={colors.onPrimary} />
            <Text style={styles.primaryButtonText}>Preview invoice</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.outlineButton,
              styles.actionButton,
              returnDisabled && styles.disabled,
              pressed && !returnDisabled && styles.pressed,
            ]}
            onPress={() =>
              router.push({
                pathname: "/sales/[id]/return",
                params: { id },
              })
            }
            disabled={returnDisabled}
            accessibilityRole="button"
            accessibilityState={{ disabled: returnDisabled }}
          >
            <RotateCcw size={18} color={colors.primary} />
            <Text style={styles.outlineButtonText}>Return items</Text>
          </Pressable>
        </View>

        {returnDisabled ? (
          <View style={styles.hintRow}>
            <Info size={14} color={colors.textSecondary} />
            <Text style={styles.hintText}>
              Returns open once this sale has synced.
            </Text>
          </View>
        ) : null}

        {/* Customer */}
        <Section title="Customer" styles={styles}>
          <View style={styles.customerRow}>
            <View style={styles.avatar}>
              {sale.customer_name?.trim() ? (
                <Text style={styles.avatarText}>
                  {sale.customer_name.trim().charAt(0).toUpperCase()}
                </Text>
              ) : (
                <User size={18} color={colors.primary} />
              )}
            </View>

            <View style={styles.flexShrink}>
              <Text style={styles.customerName}>
                {sale.customer_name || "Walk-in customer"}
              </Text>
              {sale.customer_phone ? (
                <View style={styles.inlineRow}>
                  <Phone size={12} color={colors.textSecondary} />
                  <Text style={styles.caption}>{sale.customer_phone}</Text>
                </View>
              ) : null}
            </View>
          </View>

          {sale.customer_email ? (
            <Text style={styles.bodyText}>{sale.customer_email}</Text>
          ) : null}
          {sale.customer_address ? (
            <Text style={styles.bodyText}>{sale.customer_address}</Text>
          ) : null}
        </Section>

        {/* Items */}
        <Section
          title="Furniture items"
          trailing={`${groupedItems.length} ${groupedItems.length === 1 ? "product" : "products"}`}
          styles={styles}
        >
          {groupedItems.map((item, index) => (
            <View
              key={item.key}
              style={[styles.itemBlock, index > 0 && styles.itemBlockBorder]}
            >
              <View style={styles.rowBetween}>
                <View style={styles.flexShrink}>
                  <Text style={styles.itemName}>{item.productName}</Text>
                  <Text style={styles.caption}>
                    Models:{" "}
                    {item.modelNumbers
                      .map((model) => model.split("-").pop())
                      .join(", ")}
                  </Text>
                </View>
                <Text style={styles.itemTotal}>
                  {formatAmount(item.lineTotalPaisa)}
                </Text>
              </View>

              <View style={styles.itemMeta}>
                <Text style={styles.caption}>
                  {item.quantity} × {formatAmount(item.unitPricePaisa)}
                </Text>
                <Text style={styles.caption}>
                  Cost {formatAmount(item.totalCostPaisa)}
                </Text>
              </View>
            </View>
          ))}
        </Section>

        {/* Payments */}
        <Section title="Payment history" styles={styles}>
          {payments.length === 0 ? (
            <Text style={styles.bodyText}>No payments recorded yet.</Text>
          ) : (
            payments.map((payment, index) => (
              <View
                key={payment.id}
                style={[styles.itemBlock, index > 0 && styles.itemBlockBorder]}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.itemName}>
                    {humanize(payment.payment_method || "Payment")}
                  </Text>
                  <Text style={[styles.itemTotal, { color: colors.success }]}>
                    {formatAmount(payment.amount_paisa)}
                  </Text>
                </View>

                <Text style={styles.caption}>
                  {payment.payment_date
                    ? formatDate(payment.payment_date)
                    : "-"}
                </Text>

                {payment.reference_number ? (
                  <Text style={styles.caption}>
                    Reference: {payment.reference_number}
                  </Text>
                ) : null}

                {payment.notes ? (
                  <Text style={styles.caption}>{payment.notes}</Text>
                ) : null}
              </View>
            ))
          )}
        </Section>

        {/* Bill summary */}
        <Section title="Bill summary" styles={styles}>
          <SummaryRow
            label="Subtotal"
            value={formatAmount(sale.subtotal_paisa)}
            styles={styles}
          />
          <SummaryRow
            label="Discount"
            value={formatAmount(sale.discount_paisa)}
            styles={styles}
          />
          <SummaryRow
            label="Tax"
            value={formatAmount(sale.tax_paisa)}
            styles={styles}
          />

          <View style={styles.divider} />

          <SummaryRow
            label="Total amount"
            value={formatAmount(sale.total_amount_paisa)}
            bold
            styles={styles}
          />
          <SummaryRow
            label="Paid amount"
            value={formatAmount(sale.paid_amount_paisa)}
            styles={styles}
          />
          <SummaryRow
            label="Remaining balance"
            value={formatAmount(sale.remaining_balance_paisa)}
            bold
            valueColor={hasDue ? colors.danger : undefined}
            styles={styles}
          />
        </Section>

        {/* Returns */}
        {hasCompletedReturn && (
          <Section
            title="Return summary"
            trailing={`${sale.returned_item_count} of ${sale.total_item_count} items`}
            styles={styles}
          >
            <View
              style={[
                styles.badge,
                styles.selfStart,
                { backgroundColor: colors.warningSoft },
              ]}
            >
              <Text style={[styles.badgeText, { color: colors.warning }]}>
                {returnStatusLabel}
              </Text>
            </View>

            <View style={styles.spacer} />

            <SummaryRow
              label="Returned selling amount"
              value={formatAmount(returnedSaleAmountPaisa)}
              styles={styles}
            />
            <SummaryRow
              label="Returned discount"
              value={formatAmount(returnedDiscountPaisa)}
              styles={styles}
            />

            <View style={styles.divider} />

            <SummaryRow
              label="Net returned value"
              value={formatAmount(netReturnedValuePaisa)}
              bold
              styles={styles}
            />
            <SummaryRow
              label="Original sale amount"
              value={formatAmount(sale.total_amount_paisa)}
              styles={styles}
            />

            <View style={styles.divider} />

            <SummaryRow
              label="Net sale after returns"
              value={formatAmount(netSaleAmountPaisa)}
              bold
              styles={styles}
            />
          </Section>
        )}

        {/* Profit */}
        <Section title="Profit summary" styles={styles}>
          <SummaryRow
            label="Total cost"
            value={formatAmount(sale.actual_total_cost_paisa)}
            styles={styles}
          />
          <SummaryRow
            label="Gross profit"
            value={formatAmount(sale.actual_gross_profit_paisa)}
            bold
            styles={styles}
          />
          <SummaryRow
            label="Actual profit"
            value={formatAmount(sale.actual_profit_paisa)}
            bold
            valueColor={profit < 0 ? colors.danger : colors.success}
            styles={styles}
          />
        </Section>

        {/* Notes */}
        {sale.notes ? (
          <Section title="Notes" styles={styles}>
            <Text style={styles.bodyTextFirst}>{sale.notes}</Text>
          </Section>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

/* -------------------------------------------------------------------------- */
/*  Pieces                                                                     */
/* -------------------------------------------------------------------------- */

function Section({
  title,
  trailing,
  children,
  styles,
}: {
  title: string;
  trailing?: string;
  children: React.ReactNode;
  styles: Styles;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {title}
        </Text>
        {trailing ? <Text style={styles.caption}>{trailing}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function SummaryRow({
  label,
  value,
  bold = false,
  valueColor,
  styles,
}: {
  label: string;
  value: string;
  bold?: boolean;
  valueColor?: string;
  styles: Styles;
}) {
  return (
    <View
      style={styles.summaryRow}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <Text style={[styles.summaryLabel, bold && styles.boldText]}>
        {label}
      </Text>
      <Text
        style={[
          styles.summaryValue,
          bold && styles.boldText,
          valueColor ? { color: valueColor } : null,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*  Styles                                                                     */
/* -------------------------------------------------------------------------- */

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 40 },
    loader: { flex: 1 },

    flexShrink: { flex: 1, minWidth: 0 },
    alignEnd: { alignItems: "flex-end" },
    selfStart: { alignSelf: "flex-start" },
    spacer: { height: 10 },
    pressed: { opacity: 0.8, transform: [{ scale: 0.985 }] },
    disabled: { opacity: 0.45 },

    /* Top bar */
    topBar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 18,
      paddingTop: 8,
      paddingBottom: 12,
    },
    backButton: {
      width: 44,
      height: 44,
      borderRadius: 12,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },
    topTitle: {
      fontSize: 22,
      fontWeight: "700",
      letterSpacing: -0.3,
      color: colors.text,
    },

    /* Cards */
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 16,
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: colors.border,
      marginBottom: 14,
      ...elevation,
    },
    overview: { gap: 4 },
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      marginBottom: 12,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "700",
      letterSpacing: -0.2,
      color: colors.text,
    },

    rowBetween: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      gap: 12,
    },
    inlineRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      marginTop: 3,
    },

    saleNumber: {
      fontSize: 20,
      fontWeight: "700",
      letterSpacing: -0.3,
      color: colors.primary,
    },
    caption: { fontSize: 12, color: colors.textSecondary, marginTop: 3 },
    bodyText: {
      fontSize: 14,
      lineHeight: 21,
      color: colors.text,
      marginTop: 10,
    },
    bodyTextFirst: { fontSize: 14, lineHeight: 21, color: colors.text },

    badge: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 20,
    },
    badgeText: { fontSize: 11, fontWeight: "600" },
    badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },

    divider: {
      height: StyleSheet.hairlineWidth * 2,
      backgroundColor: colors.border,
      marginVertical: 12,
    },

    /* Totals */
    totalValue: {
      fontSize: 30,
      fontWeight: "700",
      letterSpacing: -0.6,
      color: colors.text,
      marginTop: 2,
      fontVariant: ["tabular-nums"],
    },
    progressTrack: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.border,
      overflow: "hidden",
      marginTop: 12,
    },
    progressFill: { height: "100%", borderRadius: 3 },
    paidDueRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: 12,
    },
    amountStrong: {
      fontSize: 15,
      fontWeight: "700",
      marginTop: 3,
      fontVariant: ["tabular-nums"],
    },

    /* Actions */
    actions: { flexDirection: "row", gap: 10, marginBottom: 14 },
    actionButton: { flex: 1 },
    primaryButton: {
      minHeight: 48,
      paddingHorizontal: 16,
      borderRadius: 12,
      backgroundColor: colors.primary,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    primaryButtonText: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: "600",
    },
    outlineButton: {
      minHeight: 48,
      paddingHorizontal: 16,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: colors.primary,
      backgroundColor: colors.surface,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    outlineButtonText: {
      color: colors.primary,
      fontSize: 14,
      fontWeight: "600",
    },
    hintRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginTop: -4,
      marginBottom: 14,
      paddingHorizontal: 4,
    },
    hintText: { fontSize: 12, color: colors.textSecondary, flex: 1 },

    /* Customer */
    customerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
    avatar: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarText: { fontSize: 16, fontWeight: "700", color: colors.primary },
    customerName: { fontSize: 16, fontWeight: "600", color: colors.text },

    /* Items & payments */
    itemBlock: { gap: 2 },
    itemBlockBorder: {
      marginTop: 12,
      paddingTop: 12,
      borderTopWidth: StyleSheet.hairlineWidth * 2,
      borderTopColor: colors.border,
    },
    itemName: { fontSize: 15, fontWeight: "600", color: colors.text },
    itemTotal: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.primary,
      fontVariant: ["tabular-nums"],
    },
    itemMeta: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 10,
      marginTop: 2,
    },

    /* Summary rows */
    summaryRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingVertical: 7,
      gap: 12,
    },
    summaryLabel: { fontSize: 14, color: colors.textSecondary, flexShrink: 1 },
    summaryValue: {
      fontSize: 14,
      color: colors.text,
      textAlign: "right",
      fontVariant: ["tabular-nums"],
    },
    boldText: { fontWeight: "700", color: colors.text },

    /* Error */
    errorWrap: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 32,
      paddingBottom: 60,
    },
    stateIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: "center",
      justifyContent: "center",
    },
    errorTitle: {
      fontSize: 17,
      fontWeight: "700",
      color: colors.text,
      marginTop: 14,
    },
    errorText: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.textSecondary,
      textAlign: "center",
      marginTop: 6,
      marginBottom: 20,
    },
  });
}
