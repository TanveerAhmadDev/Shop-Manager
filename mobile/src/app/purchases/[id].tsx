import * as Print from "expo-print";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import JsBarcode from "jsbarcode";
import {
  ArrowLeft,
  CalendarDays,
  Package,
  Printer,
  ShoppingBag,
  Truck,
} from "lucide-react-native";
import { useMemo, useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import BarcodeLabel from "@/components/barcode-label";
import {
  getPurchaseDetails,
  PurchaseDetails,
} from "@/database/purchase-database";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";

function formatMoney(amount: number) {
  return `Rs. ${(amount / 100).toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(date: string) {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return date;

  return parsedDate.toLocaleDateString("en-PK", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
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

function StatusBadge({ status }: { status: string }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const received = status === "received";

  return (
    <View
      style={[
        styles.statusBadge,
        received ? styles.receivedBadge : styles.cancelledBadge,
      ]}
    >
      <Text
        style={[
          styles.statusText,
          received ? styles.receivedText : styles.cancelledText,
        ]}
      >
        {received ? "Received" : "Cancelled"}
      </Text>
    </View>
  );
}

function generateBarcodeSvg(value: string) {
  const barcodeData: {
    encodings?: Array<{ data: string }>;
  } = {};

  JsBarcode(barcodeData as any, value, {
    format: "CODE128",
    displayValue: false,
    height: 45,
    width: 2,
    margin: 0,
  });

  const encoding = barcodeData.encodings?.[0];

  if (!encoding?.data) {
    throw new Error(`Could not generate barcode for ${value}`);
  }

  const barWidth = 2;
  const barcodeHeight = 45;
  const width = encoding.data.length * barWidth;

  let bars = "";
  let start = -1;

  for (let i = 0; i <= encoding.data.length; i++) {
    const isBlack = encoding.data[i] === "1";

    if (isBlack && start === -1) {
      start = i;
    }

    if (!isBlack && start !== -1) {
      const barLength = (i - start) * barWidth;

      bars += `<rect
        x="${start * barWidth}"
        y="0"
        width="${barLength}"
        height="${barcodeHeight}"
        fill="#000000"
      />`;

      start = -1;
    }
  }

  return `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 ${width} ${barcodeHeight}"
      width="${width}"
      height="${barcodeHeight}"
    >
      ${bars}
    </svg>
  `;
}

export default function PurchaseDetailsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  console.log("Purchase details route ID:", id);

  const [details, setDetails] = useState<PurchaseDetails | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDetails = useCallback(() => {
    try {
      const result = getPurchaseDetails(id);

      console.log("Purchase details result:", result);
      setDetails(result);
    } catch (error) {
      console.error("Failed to load purchase details:", error);
      Alert.alert("Error", "Could not load purchase details.");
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

  if (loading) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading purchase...</Text>
      </SafeAreaView>
    );
  }

  if (!details) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ShoppingBag size={42} color={colors.textTertiary} />
        <Text style={styles.emptyTitle}>Purchase not found</Text>
        <Pressable style={styles.backAction} onPress={() => router.back()}>
          <Text style={styles.backActionText}>Go Back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const { purchase, items } = details;

  const handlePrintBarcodes = async () => {
    try {
      const startTime = Date.now();

      const inventoryItems = items.flatMap((item) =>
        item.inventory.map((inventory) => ({
          modelNumber: inventory.model_number,
          productName: item.product_name,
        })),
      );

      if (inventoryItems.length === 0) {
        Alert.alert("No Barcodes", "There are no inventory barcodes to print.");
        return;
      }

      console.log("Starting barcode generation...");

      const labels = inventoryItems
        .map((item) => {
          const barcodeSvg = generateBarcodeSvg(item.modelNumber);

          const safeProductName = item.productName
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");

          const safeModelNumber = item.modelNumber
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");

          return `
          <div class="label">
            <div class="product-name">${safeProductName}</div>
            <div class="barcode">${barcodeSvg}</div>
            <div class="model-number">${safeModelNumber}</div>
          </div>
        `;
        })
        .join("");

      console.log(
        "Barcode generation completed:",
        Date.now() - startTime,
        "ms",
      );

      console.log("Total labels generated:", inventoryItems.length);

      const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8" />

          <style>
            @page {
              size: A4 portrait;
              margin: 5mm;
            }

            * {
              box-sizing: border-box;
            }

            html, body {
              margin: 0;
              padding: 0;
              font-family: Arial, sans-serif;
            }

            .labels {
              display: grid;
              grid-template-columns: repeat(4, 50mm);
              grid-auto-rows: 30mm;
              width: 200mm;
            }

            .label {
              width: 50mm;
              height: 30mm;
              padding: 1.5mm;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              overflow: hidden;
              text-align: center;
              border: 0.1mm solid #E5E5E5;
              page-break-inside: avoid;
              break-inside: avoid;
            }

            .product-name {
              width: 100%;
              font-size: 8pt;
              font-weight: bold;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
              margin-bottom: 1mm;
            }

            .barcode {
              width: 46mm;
              height: 15mm;
              display: flex;
              align-items: center;
              justify-content: center;
            }

            .barcode svg {
              width: 46mm;
              height: 15mm;
            }

            .model-number {
              font-size: 8pt;
              font-weight: bold;
              letter-spacing: 1px;
              margin-top: 1mm;
            }
          </style>
        </head>

        <body>
          <div class="labels">
            ${labels}
          </div>
        </body>
      </html>
    `;

      console.log("HTML generated:", Date.now() - startTime, "ms");
      console.log("Opening print preview...");

      const printStartTime = Date.now();

      await Print.printAsync({ html });

      console.log(
        "Print preview operation completed:",
        Date.now() - printStartTime,
        "ms",
      );
    } catch (error) {
      console.error("Barcode printing failed:", error);

      Alert.alert(
        "Print Error",
        "Could not prepare barcode labels for printing.",
      );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <ArrowLeft size={21} color={colors.text} />
        </Pressable>

        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Purchase Details</Text>
          <Text style={styles.headerSubtitle}>{purchase.purchase_number}</Text>
        </View>

        <StatusBadge status={purchase.status} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Purchase information */}
        <View style={styles.card}>
          <View style={styles.cardHeading}>
            <ShoppingBag size={19} color={colors.primary} />
            <Text style={styles.cardTitle}>Purchase Information</Text>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.infoIcon}>
              <CalendarDays size={17} color={colors.primary} />
            </View>
            <View style={styles.infoText}>
              <Text style={styles.infoLabel}>Purchase Date</Text>
              <Text style={styles.infoValue}>
                {formatDate(purchase.purchase_date)}
              </Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.infoIcon}>
              <Package size={17} color={colors.primary} />
            </View>
            <View style={styles.infoText}>
              <Text style={styles.infoLabel}>Total Quantity</Text>
              <Text style={styles.infoValue}>
                {purchase.total_quantity} units
              </Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.infoIcon}>
              <Truck size={17} color={colors.primary} />
            </View>
            <View style={styles.infoText}>
              <Text style={styles.infoLabel}>Product Types</Text>
              <Text style={styles.infoValue}>
                {purchase.product_types} products
              </Text>
            </View>
          </View>
        </View>

        {/* Purchased products */}
        <View style={styles.card}>
          <View style={styles.cardHeading}>
            <Package size={19} color={colors.primary} />
            <Text style={styles.cardTitle}>Purchased Products</Text>
          </View>

          {items.map((item) => (
            <View key={item.purchase_item_id} style={styles.productSection}>
              <Text style={styles.productName}>{item.product_name}</Text>

              <View style={styles.productInfoRow}>
                <Text style={styles.detailLabel}>Quantity</Text>
                <Text style={styles.detailValue}>{item.quantity} units</Text>
              </View>

              <View style={styles.productInfoRow}>
                <Text style={styles.detailLabel}>Buying Price / Unit</Text>
                <Text style={styles.detailValue}>
                  {formatMoney(item.unit_purchase_price_paisa)}
                </Text>
              </View>

              <View style={styles.productInfoRow}>
                <Text style={styles.detailLabel}>Allocated Extra Cost</Text>
                <Text style={styles.detailValue}>
                  {formatMoney(item.allocated_extra_cost_paisa)}
                </Text>
              </View>

              <View style={styles.productInfoRow}>
                <Text style={styles.detailLabel}>Landed Cost / Unit</Text>
                <Text style={styles.landedCost}>
                  {formatMoney(item.landed_unit_cost_paisa)}
                </Text>
              </View>

              <View style={styles.productInfoRow}>
                <Text style={styles.detailLabel}>Remaining Quantity</Text>
                <Text style={styles.detailValue}>
                  {item.quantity_remaining} units
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* Generated inventory */}
        <View style={styles.card}>
          <View style={styles.cardHeading}>
            <Package size={19} color={colors.primary} />
            <Text style={styles.cardTitle}>Generated Inventory</Text>
          </View>

          {items.map((item) => (
            <View key={item.purchase_item_id}>
              <Text style={styles.inventoryProductName}>
                {item.product_name}
              </Text>

              {item.inventory.map((inventory) => (
                <View key={inventory.id} style={styles.inventoryRow}>
                  <View style={styles.inventoryInfo}>
                    <Text style={styles.modelNumber}>
                      {inventory.model_number}
                    </Text>
                    <Text style={styles.inventoryCost}>
                      Cost: {formatMoney(inventory.cost_price_paisa)}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.inventoryBadge,
                      inventory.status === "in_stock"
                        ? styles.inStockBadge
                        : styles.otherStatusBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.inventoryStatus,
                        inventory.status === "in_stock"
                          ? styles.inStockText
                          : styles.otherStatusText,
                      ]}
                    >
                      {inventory.status.replace("_", " ")}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          ))}
        </View>

        {/* Inventory Barcodes */}
        {items.some((item) => item.inventory.length > 0) && (
          <View style={styles.card}>
            <View style={styles.cardHeading}>
              <Package size={19} color={colors.primary} />

              <Text style={styles.cardTitle}>Inventory Barcodes</Text>
              <Pressable
                style={styles.printButton}
                onPress={handlePrintBarcodes}
              >
                <Printer size={18} color={colors.onPrimary} />

                <Text style={styles.printButtonText}>Print All Labels</Text>
              </Pressable>
            </View>

            <Text style={styles.barcodeDescription}>
              Each label represents one inventory item.
            </Text>

            <View style={styles.barcodeGrid}>
              {items.flatMap((item) =>
                item.inventory.map((inventory) => (
                  <BarcodeLabel
                    key={inventory.id}
                    modelNumber={inventory.model_number}
                    productName={item.product_name}
                  />
                )),
              )}
            </View>
          </View>
        )}

        {/* Purchase summary */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Purchase Summary</Text>

          <SummaryRow
            label="Subtotal"
            value={formatMoney(purchase.subtotal_paisa)}
          />

          <SummaryRow
            label="Transport Cost"
            value={formatMoney(purchase.transport_cost_paisa)}
          />

          <SummaryRow
            label="Other Expenses"
            value={formatMoney(purchase.other_cost_paisa)}
          />

          <View style={styles.divider} />

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Grand Total</Text>
            <Text style={styles.totalValue}>
              {formatMoney(purchase.total_amount_paisa)}
            </Text>
          </View>
        </View>

        {/* Notes */}
        {purchase.notes ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Purchase Notes</Text>
            <Text style={styles.notesText}>{purchase.notes}</Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    centerContainer: {
      flex: 1,
      backgroundColor: colors.background,
      justifyContent: "center",
      alignItems: "center",
    },
    loadingText: {
      color: colors.textSecondary,
      marginTop: 12,
      fontSize: 13,
    },
    emptyTitle: {
      fontSize: 17,
      fontWeight: "600",
      color: colors.text,
      marginTop: 12,
    },
    backAction: {
      marginTop: 18,
      backgroundColor: colors.primary,
      paddingHorizontal: 22,
      paddingVertical: 11,
      borderRadius: 8,
    },
    backActionText: {
      color: colors.onPrimary,
      fontWeight: "600",
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      paddingHorizontal: 16,
      paddingVertical: 13,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    backButton: {
      width: 40,
      height: 40,
      borderRadius: 8,
      backgroundColor: colors.background,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 12,
    },
    headerText: {
      flex: 1,
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: "600",
      color: colors.text,
    },
    headerSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 3,
    },
    statusBadge: {
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: 8,
    },
    receivedBadge: {
      backgroundColor: colors.successSoft,
    },
    cancelledBadge: {
      backgroundColor: colors.dangerSoft,
    },
    statusText: {
      fontSize: 11,
      fontWeight: "600",
    },
    receivedText: {
      color: colors.success,
    },
    cancelledText: {
      color: colors.danger,
    },
    content: {
      padding: 16,
      paddingBottom: 35,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      marginBottom: 14,
    },
    cardHeading: {
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
      marginBottom: 17,
    },
    cardTitle: {
      fontSize: 15,
      fontWeight: "600",
      color: colors.text,
      marginBottom: 14,
    },
    infoRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 15,
    },
    infoIcon: {
      width: 35,
      height: 35,
      borderRadius: 8,
      backgroundColor: colors.surfaceSecondary,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 11,
    },
    infoText: {
      flex: 1,
    },
    infoLabel: {
      fontSize: 11,
      color: colors.textSecondary,
    },
    infoValue: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
      marginTop: 3,
    },
    productSection: {
      paddingVertical: 13,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    productName: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
      marginBottom: 12,
    },
    productInfoRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 9,
    },
    detailLabel: {
      fontSize: 12,
      color: colors.textSecondary,
      flex: 1,
    },
    detailValue: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.text,
    },
    landedCost: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.primary,
    },
    inventoryProductName: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
      marginTop: 5,
      marginBottom: 8,
    },
    inventoryRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 11,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    inventoryInfo: {
      flex: 1,
    },
    modelNumber: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
    },
    inventoryCost: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 4,
    },
    inventoryBadge: {
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 7,
      marginLeft: 8,
    },
    inStockBadge: {
      backgroundColor: colors.successSoft,
    },
    otherStatusBadge: {
      backgroundColor: colors.surfaceSecondary,
    },
    inventoryStatus: {
      fontSize: 10,
      fontWeight: "600",
      textTransform: "capitalize",
    },
    inStockText: {
      color: colors.success,
    },
    otherStatusText: {
      color: colors.text,
    },
    summaryRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 13,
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
    divider: {
      height: 1,
      backgroundColor: colors.surfaceSecondary,
      marginVertical: 5,
    },
    totalRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 9,
    },
    totalLabel: {
      fontSize: 15,
      fontWeight: "600",
      color: colors.text,
    },
    totalValue: {
      fontSize: 18,
      fontWeight: "600",
      color: colors.primary,
    },
    notesText: {
      fontSize: 13,
      lineHeight: 20,
      color: colors.text,
    },
    barcodeDescription: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: -8,
      marginBottom: 14,
    },

    barcodeGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",

      gap: 6,
    },
    printButton: {
      backgroundColor: colors.primary,
      borderRadius: 8,
      paddingVertical: 12,
      paddingHorizontal: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 9,
      marginBottom: 15,
    },

    printButtonText: {
      color: colors.onPrimary,
      fontSize: 13,
      fontWeight: "600",
    },
  });
