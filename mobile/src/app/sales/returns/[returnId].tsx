import { useCallback, useState } from "react";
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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, router } from "expo-router";
import {
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Package,
  Receipt,
  RefreshCw,
} from "lucide-react-native";

import { useTheme } from "@/theme/ThemeContext";
import { getCurrentUser } from "@/services/auth";

import {
  getSaleReturnDetails,
  inspectSaleReturn,
  completeSaleReturn,
  type SaleReturnDetails,
  type ReturnItemCondition,
  type ReturnPaymentMethod,
} from "@/services/sale-returns";
import { downloadShopData } from "@/services/download-shop-data";

export default function SaleReturnDetailsScreen() {
  const { returnId } = useLocalSearchParams<{ returnId: string }>();
  const { colors } = useTheme();

  const [details, setDetails] = useState<SaleReturnDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [conditions, setConditions] = useState<
    Record<string, ReturnItemCondition>
  >({});

  const [refundInput, setRefundInput] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<ReturnPaymentMethod>("cash");

  const [savingInspection, setSavingInspection] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [isOwner, setIsOwner] = useState(false);

  const fetchDetails = useCallback(async () => {
    if (!returnId) return;

    setLoading(true);
    setError("");

    try {
      const [result, currentUser] = await Promise.all([
        getSaleReturnDetails(returnId),
        getCurrentUser(),
      ]);

      setDetails(result);

      const initialRefund =
        result.status === "pending" && result.return_type === "refund"
          ? result.refund_preview
          : result.refund_amount;

      setRefundInput(String(initialRefund ?? 0));

      const savedConditions: Record<string, ReturnItemCondition> = {};

      result.items.forEach((item) => {
        if (item.condition) {
          savedConditions[item.id] = item.condition;
        }
      });

      setConditions(savedConditions);

      // The backend remains the final authority for owner-only completion.
      const user = currentUser as { role?: string } | null;
      setIsOwner(user?.role === "owner");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load return details.",
      );
    } finally {
      setLoading(false);
    }
  }, [returnId]);

  useFocusEffect(
    useCallback(() => {
      fetchDetails();
    }, [fetchDetails]),
  );

  const formatCurrency = (amount: number | string) =>
    `Rs. ${Number(amount || 0).toLocaleString("en-PK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatDate = (date: string) => {
    if (!date) return "—";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return "—";

    return parsedDate.toLocaleDateString("en-PK", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const updateCondition = (itemId: string, condition: ReturnItemCondition) => {
    setConditions((previous) => ({
      ...previous,
      [itemId]: condition,
    }));
  };

  const handleInspection = async () => {
    if (!details) return;

    const pendingItems = details.items.filter(
      (item) => item.status === "pending",
    );

    if (pendingItems.length === 0) {
      Alert.alert("Information", "There are no pending items to inspect.");
      return;
    }

    const missingInspection = pendingItems.some((item) => !conditions[item.id]);

    if (missingInspection) {
      Alert.alert(
        "Inspection required",
        "Please select a condition for every pending item.",
      );
      return;
    }

    try {
      setSavingInspection(true);

      await inspectSaleReturn(
        returnId,
        pendingItems.map((item) => ({
          return_item_id: item.id,
          condition: conditions[item.id],
        })),
      );

      Alert.alert("Success", "Inspection saved successfully.");

      await fetchDetails();
    } catch (err) {
      Alert.alert(
        "Inspection failed",
        err instanceof Error ? err.message : "Failed to save inspection.",
      );
    } finally {
      setSavingInspection(false);
    }
  };

  const handleCompleteReturn = () => {
    if (!details || !isOwner) return;

    const refundAmount = Number(
      details.status === "pending" && details.return_type === "refund"
        ? details.refund_preview
        : details.refund_amount,
    );

    const enteredRefund = Number(refundInput);

    if (!details.refund_preview_can_complete) {
      Alert.alert(
        "Cannot complete return",
        "The full refund amount cannot currently be settled.",
      );
      return;
    }

    if (
      refundInput.trim() === "" ||
      !Number.isFinite(enteredRefund) ||
      enteredRefund < 0 ||
      enteredRefund > refundAmount
    ) {
      Alert.alert(
        "Invalid refund",
        "Enter a valid refund amount within the available limit.",
      );
      return;
    }

    if (details.items.some((item) => !item.inspected_at)) {
      Alert.alert(
        "Inspection required",
        "Please inspect every returned item before completing this return.",
      );
      return;
    }

    if (details.return_type !== "refund") {
      Alert.alert(
        "Exchange unavailable",
        "Exchange completion is not available yet.",
      );
      return;
    }

    Alert.alert(
      "Complete return",
      "Are you sure you want to complete this return?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Complete Refund",
          style: "default",
          onPress: async () => {
            try {
              setCompleting(true);

              // 1. Complete the return on the backend.
              await completeSaleReturn(returnId, {
                refund_amount: enteredRefund,
                payment_method: paymentMethod,
              });

              // 2. Download the latest store data into local SQLite.
              await downloadShopData("owner");

              // 3. Refresh the current return details.
              await fetchDetails();

              Alert.alert(
                "Success",
                "Return completed and store data refreshed successfully.",
              );
            } catch (err) {
              console.error("Return completion or data refresh failed:", err);

              Alert.alert(
                "Return completed / refresh issue",
                err instanceof Error
                  ? err.message
                  : "The return may be completed, but refreshing local store data failed. Please sync again.",
              );
            } finally {
              setCompleting(false);
            }
          },
        },
      ],
    );
  };

  const pendingItems =
    details?.items.filter((item) => item.status === "pending") ?? [];

  const allInspected =
    details?.items.every((item) => Boolean(item.inspected_at)) ?? false;

  const isPending = details?.status === "pending";

  const refundAmount = Number(
    details?.status === "pending" && details.return_type === "refund"
      ? details.refund_preview
      : (details?.refund_amount ?? 0),
  );

  const balanceAdjustmentAmount = Number(
    details?.status === "pending" && details.return_type === "refund"
      ? details.balance_adjustment_preview
      : (details?.balance_adjusted_amount ?? 0),
  );

  const selectedRefundAmount = Number(refundInput);

  const isRefundAmountValid =
    refundInput.trim() !== "" &&
    Number.isFinite(selectedRefundAmount) &&
    selectedRefundAmount >= 0 &&
    selectedRefundAmount <= refundAmount;

  const conditionOptions: {
    value: ReturnItemCondition;
    label: string;
  }[] = [
    { value: "good", label: "Good" },
    { value: "damaged", label: "Damaged" },
    { value: "needs_repair", label: "Needs Repair" },
  ];

  const paymentOptions: {
    value: ReturnPaymentMethod;
    label: string;
  }[] = [
    { value: "cash", label: "Cash" },
    { value: "bank", label: "Bank" },
    { value: "easypaisa", label: "EasyPaisa" },
    { value: "jazzcash", label: "JazzCash" },
    { value: "other", label: "Other" },
  ];

  const styles = createStyles(colors);

  if (loading) {
    return (
      <SafeAreaView
        style={[styles.safeArea, styles.centerContent]}
        edges={["bottom"]}
      >
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading return details...</Text>
      </SafeAreaView>
    );
  }

  if (error || !details) {
    return (
      <SafeAreaView
        style={[styles.safeArea, styles.centerContent, styles.screenPadding]}
        edges={["bottom"]}
      >
        <AlertCircle size={32} color={colors.danger} />
        <Text style={styles.errorText}>{error || "Return not found."}</Text>

        <Pressable style={styles.primaryButton} onPress={fetchDetails}>
          <Text style={styles.primaryButtonText}>Try Again</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <Pressable
              onPress={() => router.back()}
              style={styles.backButton}
              hitSlop={8}
            >
              <ArrowLeft size={20} color={colors.text} />
            </Pressable>

            <View style={styles.headerText}>
              <Text style={styles.returnNumber}>{details.return_number}</Text>
              <Text style={styles.subtitle}>Return Details</Text>
            </View>

            <View
              style={[
                styles.statusBadge,
                details.status === "completed"
                  ? styles.completedBadge
                  : details.status === "cancelled"
                    ? styles.cancelledBadge
                    : styles.pendingBadge,
              ]}
            >
              <Text style={styles.statusText}>
                {details.status.toUpperCase()}
              </Text>
            </View>
          </View>

          {/* Original sale and customer */}
          <View style={styles.twoColumn}>
            <View style={styles.card}>
              <View style={styles.cardHeading}>
                <Receipt size={18} color={colors.primary} />
                <Text style={styles.cardTitle}>Original Sale</Text>
              </View>

              <Text style={styles.saleNumber}>
                {details.original_sale.sale_number}
              </Text>

              <Text style={styles.mutedText}>
                {formatDate(details.original_sale.sale_date)}
              </Text>

              <View style={styles.detailLine}>
                <Text style={styles.mutedText}>Sale Total</Text>
                <Text style={styles.detailValue}>
                  {formatCurrency(details.original_sale.total_amount)}
                </Text>
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.cardHeading}>
                <Package size={18} color={colors.primary} />
                <Text style={styles.cardTitle}>Customer</Text>
              </View>

              <Text style={styles.detailValue}>
                {details.customer?.name || "Walk-in Customer"}
              </Text>

              <Text style={styles.mutedText}>
                {details.customer?.phone || "—"}
              </Text>

              <View style={styles.detailLine}>
                <Text style={styles.mutedText}>Return Date</Text>
                <Text style={styles.detailValue}>
                  {formatDate(details.return_date)}
                </Text>
              </View>
            </View>
          </View>

          {/* Return summary */}
          <View style={styles.summaryGrid}>
            <SummaryCard
              label="Return Type"
              value={details.return_type.toUpperCase()}
              styles={styles}
            />
            <SummaryCard
              label="Return Total"
              value={formatCurrency(details.return_total)}
              styles={styles}
            />
            <SummaryCard
              label="Balance Adjustment"
              value={formatCurrency(balanceAdjustmentAmount)}
              styles={styles}
            />
            <SummaryCard
              label={isPending ? "Maximum Refund" : "Actual Refund"}
              value={formatCurrency(refundAmount)}
              styles={styles}
            />
          </View>

          {/* Reason */}
          {details.reason ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Return Reason</Text>
              <Text style={styles.bodyText}>{details.reason}</Text>
            </View>
          ) : null}

          {/* Returned items and inspection */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeading}>
              <View>
                <Text style={styles.sectionTitle}>Returned Furniture</Text>
                <Text style={styles.mutedText}>
                  Inspect the condition of each returned item.
                </Text>
              </View>
            </View>

            {details.items.map((item) => {
              const canInspect =
                isPending && item.status === "pending" && !item.inspected_at;

              return (
                <View key={item.id} style={styles.itemCard}>
                  <View style={styles.itemTop}>
                    <View style={styles.itemInfo}>
                      <Text style={styles.itemName}>{item.product_name}</Text>
                      <Text style={styles.mutedText}>
                        Model: {item.model_number || "—"}
                      </Text>
                      <Text style={styles.mutedText}>
                        Inventory: {item.inventory_status || "—"}
                      </Text>
                    </View>

                    <Text style={styles.itemAmount}>
                      {formatCurrency(item.return_amount)}
                    </Text>
                  </View>

                  <View style={styles.conditionOptions}>
                    {conditionOptions.map((option) => {
                      const selected = conditions[item.id] === option.value;

                      return (
                        <Pressable
                          key={option.value}
                          disabled={!canInspect}
                          onPress={() => updateCondition(item.id, option.value)}
                          style={[
                            styles.conditionButton,
                            selected && styles.conditionButtonSelected,
                            !canInspect && styles.disabledControl,
                          ]}
                        >
                          <Text
                            style={[
                              styles.conditionText,
                              selected && styles.conditionTextSelected,
                            ]}
                          >
                            {option.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {item.inspected_at ? (
                    <View style={styles.inspectedRow}>
                      <CheckCircle2 size={15} color="#16A34A" />
                      <Text style={styles.inspectedText}>
                        Inspected · {formatDate(item.inspected_at)}
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })}

            {isPending && pendingItems.length > 0 ? (
              <Pressable
                style={[
                  styles.primaryButton,
                  savingInspection && styles.disabledControl,
                ]}
                disabled={savingInspection}
                onPress={handleInspection}
              >
                {savingInspection ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryButtonText}>Save Inspection</Text>
                )}
              </Pressable>
            ) : null}
          </View>

          {/* Refund history */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Refund History</Text>

            {details.refunds.records.length === 0 ? (
              <Text style={styles.mutedText}>No refund recorded yet.</Text>
            ) : (
              details.refunds.records.map((refund) => (
                <View key={refund.id} style={styles.refundRow}>
                  <View>
                    <Text style={styles.refundAmount}>
                      {formatCurrency(refund.amount)}
                    </Text>
                    <Text style={styles.mutedText}>
                      {refund.payment_method} · {formatDate(refund.refund_date)}
                    </Text>
                    {refund.reference_number ? (
                      <Text style={styles.mutedText}>
                        Ref: {refund.reference_number}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))
            )}
          </View>

          {/* Complete refund: owner only */}
          {isPending && isOwner ? (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Complete Return</Text>

              {!allInspected ? (
                <View style={styles.warningBox}>
                  <AlertCircle size={18} color="#D97706" />
                  <Text style={styles.warningText}>
                    Inspect every returned item before completing this return.
                  </Text>
                </View>
              ) : details.return_type === "exchange" ? (
                <View style={styles.warningBox}>
                  <AlertCircle size={18} color="#D97706" />
                  <Text style={styles.warningText}>
                    Exchange completion is not available yet.
                  </Text>
                </View>
              ) : (
                <>
                  <View style={styles.refundSummary}>
                    <View style={styles.refundSummaryItem}>
                      <Text style={styles.mutedText}>Return Total</Text>
                      <Text style={styles.detailValue}>
                        {formatCurrency(details.return_total)}
                      </Text>
                    </View>

                    <View style={styles.refundSummaryItem}>
                      <Text style={styles.mutedText}>Maximum Refund</Text>
                      <Text style={styles.refundAmount}>
                        {formatCurrency(refundAmount)}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.inputLabel}>Enter Refund Amount</Text>

                  <TextInput
                    value={refundInput}
                    onChangeText={setRefundInput}
                    keyboardType="decimal-pad"
                    placeholder="Enter amount"
                    placeholderTextColor={colors.textSecondary}
                    style={styles.input}
                  />

                  <Text style={styles.helperText}>
                    You can refund up to {formatCurrency(refundAmount)}.
                  </Text>

                  {!isRefundAmountValid ? (
                    <Text style={styles.validationText}>
                      Enter a valid amount not exceeding the maximum refundable
                      amount.
                    </Text>
                  ) : null}

                  {isRefundAmountValid && selectedRefundAmount > 0 ? (
                    <>
                      <Text style={styles.inputLabel}>
                        Refund Payment Method
                      </Text>

                      <View style={styles.paymentOptions}>
                        {paymentOptions.map((option) => {
                          const selected = paymentMethod === option.value;

                          return (
                            <Pressable
                              key={option.value}
                              onPress={() => setPaymentMethod(option.value)}
                              style={[
                                styles.paymentButton,
                                selected && styles.paymentButtonSelected,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.paymentText,
                                  selected && styles.paymentTextSelected,
                                ]}
                              >
                                {option.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </>
                  ) : null}

                  <Pressable
                    onPress={handleCompleteReturn}
                    disabled={
                      completing ||
                      !isRefundAmountValid ||
                      !details.refund_preview_can_complete ||
                      !allInspected
                    }
                    style={[
                      styles.completeButton,
                      (completing || !isRefundAmountValid) &&
                        styles.disabledControl,
                    ]}
                  >
                    {completing ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryButtonText}>
                        Complete Refund
                      </Text>
                    )}
                  </Pressable>
                </>
              )}
            </View>
          ) : null}

          {isPending && !isOwner ? (
            <View style={styles.infoBox}>
              <Text style={styles.infoText}>
                Only the shop owner can complete this refund.
              </Text>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function SummaryCard({
  label,
  value,
  styles,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  );
}

function createStyles(colors: ReturnType<typeof useTheme>["colors"]) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    flex: {
      flex: 1,
    },
    screenPadding: {
      padding: 20,
    },
    centerContent: {
      alignItems: "center",
      justifyContent: "center",
      gap: 14,
    },
    loadingText: {
      color: colors.textSecondary,
      fontSize: 14,
    },
    errorText: {
      color: colors.danger,
      fontSize: 14,
      textAlign: "center",
    },
    scrollContent: {
      padding: 16,
      paddingBottom: 36,
      gap: 14,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 4,
    },
    backButton: {
      width: 42,
      height: 42,
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    headerText: {
      flex: 1,
    },
    returnNumber: {
      color: colors.text,
      fontSize: 19,
      fontWeight: "700",
    },
    subtitle: {
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 2,
    },
    statusBadge: {
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 20,
    },
    completedBadge: {
      backgroundColor: "#16A34A18",
    },
    cancelledBadge: {
      backgroundColor: "#DC262618",
    },
    pendingBadge: {
      backgroundColor: "#D9770618",
    },
    statusText: {
      color: colors.text,
      fontSize: 10,
      fontWeight: "700",
    },
    twoColumn: {
      flexDirection: "row",
      gap: 10,
    },
    card: {
      flex: 1,
      minWidth: 0,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 14,
    },
    cardHeading: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      marginBottom: 12,
    },
    cardTitle: {
      color: colors.text,
      fontSize: 14,
      fontWeight: "700",
    },
    saleNumber: {
      color: colors.primary,
      fontSize: 16,
      fontWeight: "700",
      marginBottom: 4,
    },
    mutedText: {
      color: colors.textSecondary,
      fontSize: 12,
      lineHeight: 18,
    },
    detailLine: {
      marginTop: 12,
      gap: 3,
    },
    detailValue: {
      color: colors.text,
      fontSize: 13,
      fontWeight: "600",
    },
    summaryGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
    },
    summaryCard: {
      width: "48%",
      flexGrow: 1,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 13,
      padding: 13,
    },
    summaryLabel: {
      color: colors.textSecondary,
      fontSize: 11,
    },
    summaryValue: {
      color: colors.text,
      fontSize: 15,
      fontWeight: "700",
      marginTop: 7,
    },
    bodyText: {
      color: colors.textSecondary,
      fontSize: 13,
      marginTop: 7,
      lineHeight: 19,
    },
    sectionCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 15,
      padding: 15,
      gap: 13,
    },
    sectionHeading: {
      flexDirection: "row",
      justifyContent: "space-between",
    },
    sectionTitle: {
      color: colors.text,
      fontSize: 16,
      fontWeight: "700",
    },
    itemCard: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
      gap: 12,
    },
    itemTop: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 10,
    },
    itemInfo: {
      flex: 1,
      gap: 3,
    },
    itemName: {
      color: colors.text,
      fontSize: 14,
      fontWeight: "700",
    },
    itemAmount: {
      color: colors.text,
      fontSize: 14,
      fontWeight: "700",
    },
    conditionOptions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 7,
    },
    conditionButton: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 9,
      paddingHorizontal: 10,
      paddingVertical: 9,
    },
    conditionButtonSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primary + "15",
    },
    conditionText: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: "600",
    },
    conditionTextSelected: {
      color: colors.primary,
    },
    inspectedRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    inspectedText: {
      color: "#16A34A",
      fontSize: 11,
      fontWeight: "600",
    },
    primaryButton: {
      minHeight: 46,
      borderRadius: 11,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 18,
      paddingVertical: 12,
    },
    primaryButtonText: {
      color: "#FFFFFF",
      fontSize: 13,
      fontWeight: "700",
    },
    refundRow: {
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    refundAmount: {
      color: "#16A34A",
      fontSize: 15,
      fontWeight: "700",
    },
    warningBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
      backgroundColor: "#D9770618",
      borderRadius: 10,
      padding: 12,
    },
    warningText: {
      color: "#D97706",
      flex: 1,
      fontSize: 12,
      lineHeight: 18,
    },
    refundSummary: {
      flexDirection: "row",
      gap: 10,
    },
    refundSummaryItem: {
      flex: 1,
      backgroundColor: colors.background,
      borderRadius: 10,
      padding: 12,
      gap: 5,
    },
    inputLabel: {
      color: colors.text,
      fontSize: 13,
      fontWeight: "600",
      marginTop: 3,
    },
    input: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 13,
      paddingVertical: 12,
      color: colors.text,
      fontSize: 14,
    },
    helperText: {
      color: colors.textSecondary,
      fontSize: 11,
    },
    validationText: {
      color: colors.danger,
      fontSize: 11,
    },
    paymentOptions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    paymentButton: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 9,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    paymentButtonSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primary + "15",
    },
    paymentText: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: "600",
    },
    paymentTextSelected: {
      color: colors.primary,
    },
    completeButton: {
      minHeight: 48,
      borderRadius: 11,
      backgroundColor: "#16A34A",
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 18,
      paddingVertical: 12,
    },
    disabledControl: {
      opacity: 0.5,
    },
    infoBox: {
      backgroundColor: colors.iconBackground,
      borderRadius: 10,
      padding: 13,
    },
    infoText: {
      color: colors.textSecondary,
      fontSize: 12,
      lineHeight: 18,
    },
  });
}
