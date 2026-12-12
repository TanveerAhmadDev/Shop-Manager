import { useCallback, useState } from "react";
import { useLocalSearchParams, router, useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowLeft } from "lucide-react-native";

import {
  getSaleDetails,
  type CompleteSaleDetails,
} from "@/services/sale-details-local";
import { useTheme } from "@/theme/ThemeContext";

export default function SaleDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();

  const [details, setDetails] = useState<CompleteSaleDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const styles = createStyles(colors);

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

  const formatAmount = (paisa: number) => {
    return `Rs. ${(Number(paisa || 0) / 100).toLocaleString("en-PK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatDate = (date: string) => {
    if (!date) return "-";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return date;
    }

    return parsedDate.toLocaleString("en-PK", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      </SafeAreaView>
    );
  }

  if (error || !details) {
    return (
      <SafeAreaView style={styles.container}>
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <ArrowLeft size={20} color={colors.text} />
          <Text style={styles.backText}>Back to Sales</Text>
        </Pressable>

        <Text style={styles.errorText}>
          {error || "Sale details not available."}
        </Text>
      </SafeAreaView>
    );
  }

  const { sale, items, payments } = details;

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

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Header */}
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <ArrowLeft size={20} color={colors.text} />
            <Text style={styles.backText}>Back</Text>
          </Pressable>

          <Text style={styles.title}>Sale Details</Text>
          <Text style={styles.subtitle}>
            View sale information and payment details.
          </Text>
        </View>

        {/* Sale Information */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.saleNumber}>{sale.sale_number}</Text>

              {sale.local_sale_number &&
              sale.local_sale_number !== sale.sale_number ? (
                <Text style={styles.localSaleNumber}>
                  Offline Reference: {sale.local_sale_number}
                </Text>
              ) : null}
            </View>

            <View
              style={[
                styles.syncBadge,
                sale.sync_status === "pending"
                  ? styles.pendingBadge
                  : styles.syncedBadge,
              ]}
            >
              <Text
                style={[
                  styles.syncText,
                  sale.sync_status === "pending"
                    ? styles.pendingText
                    : styles.syncedText,
                ]}
              >
                {sale.sync_status === "pending" ? "Pending Sync" : "Synced"}
              </Text>
            </View>
          </View>

          <Text style={styles.dateLabel}>Sale Date</Text>
          <Text style={styles.normalText}>{formatDate(sale.sale_date)}</Text>

          <View style={styles.divider} />

          <Text style={styles.label}>Sale Status</Text>
          <Text style={styles.normalText}>{sale.status || "Completed"}</Text>
        </View>

        {/* Invoice Button */}
        <Pressable
          style={styles.invoiceButton}
          onPress={() =>
            router.push({
              pathname: "/sales/[id]/invoice",
              params: { id },
            })
          }
        >
          <Text style={styles.invoiceButtonText}>Preview Invoice</Text>
        </Pressable>

        {/* Customer Information */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Customer Information</Text>

          <Text style={styles.customerName}>
            {sale.customer_name || "Walk-in Customer"}
          </Text>

          {sale.customer_phone ? (
            <Text style={styles.normalText}>{sale.customer_phone}</Text>
          ) : null}

          {sale.customer_email ? (
            <Text style={styles.normalText}>{sale.customer_email}</Text>
          ) : null}

          {sale.customer_address ? (
            <Text style={styles.normalText}>{sale.customer_address}</Text>
          ) : null}
        </View>

        {/* Furniture Items */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Furniture Items</Text>
            <Text style={styles.mutedText}>{groupedItems.length} products</Text>
          </View>

          {groupedItems.map((item) => (
            <View key={item.key} style={styles.itemContainer}>
              <Text style={styles.itemName}>{item.productName}</Text>

              <Text style={styles.itemModel}>
                Models:{" "}
                {item.modelNumbers
                  .map((model) => model.split("-").pop())
                  .join(", ")}
              </Text>

              <View style={styles.itemDetailRow}>
                <Text style={styles.mutedText}>Quantity</Text>
                <Text style={styles.itemDetailValue}>{item.quantity}</Text>
              </View>

              <View style={styles.itemDetailRow}>
                <Text style={styles.mutedText}>Unit Selling Price</Text>
                <Text style={styles.itemDetailValue}>
                  {formatAmount(item.unitPricePaisa)}
                </Text>
              </View>

              <View style={styles.itemDetailRow}>
                <Text style={styles.mutedText}>Total Selling Amount</Text>
                <Text style={styles.itemPrice}>
                  {formatAmount(item.lineTotalPaisa)}
                </Text>
              </View>

              <View style={styles.itemDetailRow}>
                <Text style={styles.mutedText}>Total Cost</Text>
                <Text style={styles.itemDetailValue}>
                  {formatAmount(item.totalCostPaisa)}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* Payment History */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Payment History</Text>

          {payments.length === 0 ? (
            <Text style={styles.mutedText}>No payments recorded yet.</Text>
          ) : (
            payments.map((payment) => (
              <View key={payment.id} style={styles.paymentContainer}>
                <View style={styles.rowBetween}>
                  <Text style={styles.paymentMethod}>
                    {(payment.payment_method || "Payment").toUpperCase()}
                  </Text>

                  <Text style={styles.paymentAmount}>
                    {formatAmount(payment.amount_paisa)}
                  </Text>
                </View>

                <Text style={styles.mutedText}>
                  {payment.payment_date
                    ? formatDate(payment.payment_date)
                    : "-"}
                </Text>

                {payment.reference_number ? (
                  <Text style={styles.mutedText}>
                    Reference: {payment.reference_number}
                  </Text>
                ) : null}

                {payment.notes ? (
                  <Text style={styles.mutedText}>{payment.notes}</Text>
                ) : null}
              </View>
            ))
          )}
        </View>

        {/* Bill Summary */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Bill Summary</Text>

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
            label="Total Amount"
            value={formatAmount(sale.total_amount_paisa)}
            bold
            styles={styles}
          />

          <SummaryRow
            label="Paid Amount"
            value={formatAmount(sale.paid_amount_paisa)}
            styles={styles}
          />

          <SummaryRow
            label="Remaining Balance"
            value={formatAmount(sale.remaining_balance_paisa)}
            bold
            styles={styles}
          />
        </View>

        {/* Profit Summary */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Profit Summary</Text>

          <SummaryRow
            label="Total Cost"
            value={formatAmount(sale.actual_total_cost_paisa)}
            styles={styles}
          />

          <SummaryRow
            label="Gross Profit"
            value={formatAmount(sale.actual_gross_profit_paisa)}
            bold
            styles={styles}
          />

          <SummaryRow
            label="Actual Profit"
            value={formatAmount(sale.actual_profit_paisa)}
            bold
            styles={styles}
          />
        </View>

        {/* Notes */}
        {sale.notes ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Notes</Text>
            <Text style={styles.normalText}>{sale.notes}</Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryRow({
  label,
  value,
  bold = false,
  styles,
}: {
  label: string;
  value: string;
  bold?: boolean;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.summaryLabel, bold && styles.boldText]}>
        {label}
      </Text>

      <Text style={[styles.summaryValue, bold && styles.boldText]}>
        {value}
      </Text>
    </View>
  );
}

function createStyles(colors: any) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      padding: 20,
      paddingBottom: 35,
    },
    loader: {
      flex: 1,
    },
    header: {
      marginBottom: 20,
    },
    backButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginBottom: 18,
    },
    backText: {
      fontSize: 14,
      color: colors.text,
      fontWeight: "600",
    },
    title: {
      fontSize: 25,
      fontWeight: "600",
      color: colors.text,
    },
    subtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      marginTop: 5,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      padding: 17,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 14,
    },
    rowBetween: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 10,
    },
    saleNumber: {
      fontSize: 18,
      fontWeight: "600",
      color: colors.primary,
    },
    localSaleNumber: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 5,
    },
    syncBadge: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 20,
    },
    pendingBadge: {
      backgroundColor: colors.warningSoft,
    },
    syncedBadge: {
      backgroundColor: colors.successSoft,
    },
    syncText: {
      fontSize: 11,
      fontWeight: "600",
    },
    pendingText: {
      color: colors.warning,
    },
    syncedText: {
      color: colors.success,
    },
    dateLabel: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 18,
      marginBottom: 5,
    },
    label: {
      fontSize: 12,
      color: colors.textSecondary,
      marginBottom: 5,
    },
    normalText: {
      fontSize: 13,
      color: colors.text,
      marginTop: 5,
      lineHeight: 20,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: 14,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colors.text,
      marginBottom: 15,
    },
    customerName: {
      fontSize: 15,
      fontWeight: "600",
      color: colors.text,
    },
    invoiceButton: {
      backgroundColor: colors.primary,
      paddingVertical: 14,
      borderRadius: 8,
      alignItems: "center",
      marginVertical: 12,
    },
    invoiceButtonText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: "600",
    },
    itemContainer: {
      paddingVertical: 13,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    itemName: {
      flex: 1,
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
    },
    itemModel: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 5,
    },
    itemDetailRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 7,
    },
    itemDetailValue: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.text,
      textAlign: "right",
    },
    itemPrice: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.primary,
    },
    paymentContainer: {
      paddingVertical: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    paymentMethod: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
    },
    paymentAmount: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.success,
    },
    mutedText: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 5,
    },
    summaryRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      paddingVertical: 8,
      gap: 10,
    },
    summaryLabel: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    summaryValue: {
      fontSize: 13,
      color: colors.text,
      textAlign: "right",
    },
    boldText: {
      fontWeight: "600",
      color: colors.text,
    },
    errorText: {
      color: colors.danger,
      fontSize: 14,
      padding: 20,
    },
  });
}
