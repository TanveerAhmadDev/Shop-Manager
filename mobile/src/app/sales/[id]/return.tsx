import { useCallback, useState } from "react";
import { useFocusEffect, useLocalSearchParams, router } from "expo-router";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowLeft, Check, Package, RefreshCw } from "lucide-react-native";

import {
  getSaleDetails,
  type CompleteSaleDetails,
} from "@/services/sale-details-local";

import {
  getCloudSaleForReturn,
  createCloudSaleReturn,
  type CloudReturnSaleDetails,
  type CloudReturnSaleItem,
} from "@/services/sale-returns";

import { useTheme } from "@/theme/ThemeContext";

type ReturnableItem = CloudReturnSaleItem & {
  has_return_request: boolean;
};

export default function ReturnSaleItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();

  const [localDetails, setLocalDetails] = useState<CompleteSaleDetails | null>(
    null,
  );

  const [cloudDetails, setCloudDetails] =
    useState<CloudReturnSaleDetails | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [reason, setReason] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const styles = createStyles(colors);

  const loadSale = useCallback(() => {
    let active = true;

    async function load() {
      try {
        setLoading(true);
        setError("");
        setSelectedIds([]);
        setReason("");
        setCloudDetails(null);

        if (!id) {
          throw new Error("Sale ID is missing.");
        }

        // First load the sale from local SQLite.
        const localSale = getSaleDetails(id);

        if (!localSale) {
          throw new Error("Sale not found on this device.");
        }

        if (
          localSale.sale.sync_status !== "synced" ||
          !localSale.sale.cloud_id
        ) {
          throw new Error(
            "This sale has not synchronized with the server. Synchronize the sale before requesting a return.",
          );
        }

        if (localSale.sale.status !== "completed") {
          throw new Error("Only completed sales can have return requests.");
        }

        if (active) {
          setLocalDetails(localSale);
        }

        // Fetch authoritative sale information from PostgreSQL.
        const cloudSale = await getCloudSaleForReturn(localSale.sale.cloud_id);

        if (!active) return;

        if (cloudSale.sale.status !== "completed") {
          throw new Error(
            "Only completed cloud sales can have return requests.",
          );
        }

        // Ensure the backend provides return-status information.
        const missingReturnStatus = cloudSale.items.some(
          (item) =>
            typeof (item as ReturnableItem).has_return_request !== "boolean",
        );

        if (missingReturnStatus) {
          throw new Error(
            "The server is not providing item return-status information. Please update the backend before creating return requests.",
          );
        }

        setCloudDetails(cloudSale);
      } catch (err) {
        console.error("Load return sale error:", err);

        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load sale information.",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [id]);

  useFocusEffect(loadSale);

  const formatAmount = (amount: number | string) => {
    const value = Number(amount || 0);

    return `Rs. ${value.toLocaleString("en-PK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const eligibleItems = (cloudDetails?.items || []) as ReturnableItem[];

  // Only individual inventory items can be returned.
  const returnableItems = eligibleItems.filter(
    (item) =>
      item.type === "individual" &&
      item.quantity === 1 &&
      Boolean(item.inventory_item_id) &&
      Boolean(item.model_number),
  );

  const toggleItem = (item: ReturnableItem) => {
    if (item.has_return_request || submitting) {
      return;
    }

    setSelectedIds((previous) =>
      previous.includes(item.id)
        ? previous.filter((itemId) => itemId !== item.id)
        : [...previous, item.id],
    );
  };

  const selectedItems = returnableItems.filter((item) =>
    selectedIds.includes(item.id),
  );

  const estimatedRefund = selectedItems.reduce(
    (total, item) => total + Number(item.unit_sale_price || 0),
    0,
  );

  const handleSubmit = async () => {
    if (!cloudDetails || !localDetails) {
      Alert.alert("Error", "Sale information is not available.");
      return;
    }

    if (selectedIds.length === 0) {
      Alert.alert(
        "Select items",
        "Please select at least one furniture item to return.",
      );
      return;
    }

    // Recheck the return flags before submission.
    const latestSelectedItems = returnableItems.filter((item) =>
      selectedIds.includes(item.id),
    );

    if (
      latestSelectedItems.length !== selectedIds.length ||
      latestSelectedItems.some((item) => item.has_return_request)
    ) {
      Alert.alert(
        "Item unavailable",
        "One or more selected items already have a return request. Reload the sale and try again.",
      );
      return;
    }

    Alert.alert(
      "Submit return request",
      `Create a refund return request for ${selectedIds.length} selected item(s)?`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Submit Request",
          onPress: submitReturn,
        },
      ],
    );
  };

  const submitReturn = async () => {
    if (!localDetails?.sale.cloud_id || selectedIds.length === 0) {
      return;
    }

    try {
      setSubmitting(true);

      const result = await createCloudSaleReturn({
        cloudSaleId: localDetails.sale.cloud_id,
        returnType: "refund",
        reason: reason.trim() || undefined,
        saleItemIds: selectedIds,
      });

      Alert.alert(
        "Return Request Created",
        `Your return request has been submitted successfully.\n\nReturn Number: ${
          result.return_number || result.id
        }\nStatus: ${result.status || "pending"}`,
        [
          {
            text: "OK",
            onPress: () => router.back(),
          },
        ],
      );
    } catch (err) {
      console.error("Create return request error:", err);

      Alert.alert(
        "Return Request Failed",
        err instanceof Error ? err.message : "Unable to submit return request.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator
          size="large"
          color={colors.primary}
          style={styles.loader}
        />
        <Text style={styles.loadingText}>Loading sale items...</Text>
      </SafeAreaView>
    );
  }

  if (error || !cloudDetails || !localDetails) {
    return (
      <SafeAreaView style={styles.container}>
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <ArrowLeft size={20} color={colors.text} />
          <Text style={styles.backText}>Back to Sale</Text>
        </Pressable>

        <View style={styles.errorCard}>
          <Text style={styles.errorTitle}>Cannot Create Return</Text>
          <Text style={styles.errorText}>
            {error || "Sale information could not be loaded."}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const unavailableCount = eligibleItems.filter(
    (item) => item.has_return_request,
  ).length;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <ArrowLeft size={20} color={colors.text} />
            <Text style={styles.backText}>Back to Sale</Text>
          </Pressable>

          <Text style={styles.title}>Return Sale Items</Text>

          <Text style={styles.subtitle}>
            Select the furniture items the customer wants to return.
          </Text>
        </View>

        {/* Sale Information */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Original Sale</Text>

          <Text style={styles.saleNumber}>{cloudDetails.sale.sale_number}</Text>

          <Text style={styles.normalText}>
            Customer: {cloudDetails.sale.customer_name || "Walk-in Customer"}
          </Text>

          <Text style={styles.normalText}>
            Total: {formatAmount(cloudDetails.sale.total_amount)}
          </Text>
        </View>

        {/* Return Instructions */}
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>Return Information</Text>

          <Text style={styles.infoText}>
            Only individual furniture items can be returned. Items with an
            existing pending or completed return request cannot be selected
            again.
          </Text>
        </View>

        {/* Items */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Select Items</Text>

            <Text style={styles.mutedText}>{selectedIds.length} selected</Text>
          </View>

          {returnableItems.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Package size={28} color={colors.textSecondary} />
              <Text style={styles.emptyTitle}>No returnable items</Text>
              <Text style={styles.mutedText}>
                This sale has no eligible individual furniture items.
              </Text>
            </View>
          ) : (
            returnableItems.map((item) => {
              const unavailable = item.has_return_request;
              const selected = selectedIds.includes(item.id);

              return (
                <Pressable
                  key={item.id}
                  disabled={unavailable || submitting}
                  onPress={() => toggleItem(item)}
                  style={[
                    styles.itemCard,
                    selected && styles.selectedItem,
                    unavailable && styles.disabledItem,
                  ]}
                >
                  <View style={styles.itemTop}>
                    <View
                      style={[
                        styles.checkbox,
                        selected && styles.checkboxSelected,
                        unavailable && styles.checkboxDisabled,
                      ]}
                    >
                      {selected ? (
                        <Check size={15} color={colors.onPrimary} />
                      ) : null}
                    </View>

                    <View style={styles.itemInformation}>
                      <Text style={styles.itemName}>{item.product_name}</Text>

                      <Text style={styles.itemModel}>
                        Model: {item.model_number || "-"}
                      </Text>
                    </View>

                    <Text style={styles.itemPrice}>
                      {formatAmount(item.unit_sale_price)}
                    </Text>
                  </View>

                  {unavailable ? (
                    <Text style={styles.unavailableText}>
                      Return already requested
                    </Text>
                  ) : selected ? (
                    <Text style={styles.selectedText}>Selected for return</Text>
                  ) : null}
                </Pressable>
              );
            })
          )}

          {unavailableCount > 0 ? (
            <Text style={styles.mutedText}>
              {unavailableCount} item(s) already have a return request.
            </Text>
          ) : null}
        </View>

        {/* Return Reason */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Reason for Return</Text>

          <Text style={styles.fieldLabel}>
            Explain why the customer is returning these items.
          </Text>

          <TextInput
            style={styles.reasonInput}
            value={reason}
            onChangeText={setReason}
            placeholder="Enter return reason (optional)"
            placeholderTextColor={colors.textSecondary}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            editable={!submitting}
          />
        </View>

        {/* Refund Summary */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Return Summary</Text>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Selected Items</Text>
            <Text style={styles.summaryValue}>{selectedIds.length}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.summaryRow}>
            <Text style={styles.summaryTotalLabel}>Estimated Return Value</Text>

            <Text style={styles.summaryTotalValue}>
              {formatAmount(estimatedRefund)}
            </Text>
          </View>

          <Text style={styles.disclaimer}>
            This is an estimated item value. The final refund or balance
            adjustment is calculated by the server when the return is inspected
            and completed.
          </Text>
        </View>

        {/* Submit */}
        <Pressable
          style={[
            styles.submitButton,
            (selectedIds.length === 0 || submitting) && styles.submitDisabled,
          ]}
          onPress={handleSubmit}
          disabled={selectedIds.length === 0 || submitting}
        >
          {submitting ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <>
              <RefreshCw size={17} color={colors.onPrimary} />
              <Text style={styles.submitButtonText}>
                Submit Refund Return Request
              </Text>
            </>
          )}
        </Pressable>

        <Text style={styles.footerText}>
          Submitting this request does not immediately refund the customer or
          change inventory. The return must be inspected and completed by the
          shop owner.
        </Text>
      </ScrollView>
    </SafeAreaView>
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
      paddingBottom: 40,
    },
    loader: {
      flex: 1,
    },
    loadingText: {
      textAlign: "center",
      color: colors.textSecondary,
      marginBottom: 20,
    },
    header: {
      marginBottom: 18,
    },
    backButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginBottom: 18,
    },
    backText: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
    },
    title: {
      fontSize: 25,
      fontWeight: "600",
      color: colors.text,
    },
    subtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      marginTop: 6,
      lineHeight: 19,
    },
    card: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 16,
      marginBottom: 14,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colors.text,
      marginBottom: 13,
    },
    saleNumber: {
      fontSize: 17,
      fontWeight: "600",
      color: colors.primary,
      marginBottom: 7,
    },
    normalText: {
      fontSize: 13,
      color: colors.text,
      marginTop: 5,
    },
    infoCard: {
      backgroundColor: colors.infoSoft,
      borderRadius: 9,
      padding: 15,
      marginBottom: 14,
    },
    infoTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.info,
      marginBottom: 6,
    },
    infoText: {
      fontSize: 12,
      lineHeight: 19,
      color: colors.text,
    },
    rowBetween: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 8,
    },
    itemCard: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 9,
      padding: 12,
      marginBottom: 10,
    },
    selectedItem: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    disabledItem: {
      opacity: 0.55,
    },
    itemTop: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 6,
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    checkboxSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    checkboxDisabled: {
      backgroundColor: colors.surface,
    },
    itemInformation: {
      flex: 1,
    },
    itemName: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
    },
    itemModel: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 4,
    },
    itemPrice: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.text,
    },
    selectedText: {
      fontSize: 11,
      fontWeight: "600",
      color: colors.primary,
      marginTop: 9,
      marginLeft: 32,
    },
    unavailableText: {
      fontSize: 11,
      fontWeight: "600",
      color: colors.warning,
      marginTop: 9,
      marginLeft: 32,
    },
    mutedText: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    emptyContainer: {
      alignItems: "center",
      paddingVertical: 20,
      gap: 8,
    },
    emptyTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
    },
    fieldLabel: {
      fontSize: 12,
      color: colors.textSecondary,
      marginBottom: 9,
    },
    reasonInput: {
      minHeight: 100,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      padding: 12,
      fontSize: 13,
      color: colors.text,
      backgroundColor: colors.inputBackground,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: 12,
    },
    summaryRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 10,
      paddingVertical: 6,
    },
    summaryLabel: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    summaryValue: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
    },
    summaryTotalLabel: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
    },
    summaryTotalValue: {
      fontSize: 16,
      fontWeight: "700",
      color: colors.primary,
    },
    disclaimer: {
      fontSize: 11,
      lineHeight: 17,
      color: colors.textSecondary,
      marginTop: 8,
    },
    submitButton: {
      minHeight: 50,
      borderRadius: 9,
      backgroundColor: colors.primary,
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      gap: 9,
      paddingHorizontal: 15,
      marginTop: 2,
    },
    submitDisabled: {
      opacity: 0.5,
    },
    submitButtonText: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: "600",
    },
    footerText: {
      fontSize: 11,
      lineHeight: 17,
      color: colors.textSecondary,
      textAlign: "center",
      marginTop: 13,
    },
    errorCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 17,
      marginTop: 10,
    },
    errorTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colors.danger,
      marginBottom: 8,
    },
    errorText: {
      fontSize: 13,
      lineHeight: 20,
      color: colors.text,
    },
  });
}
