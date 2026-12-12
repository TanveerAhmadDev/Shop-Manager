import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Clock, Package } from "lucide-react-native";
import { useMemo, useEffect, useState } from "react";

import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  getInventoryItemDetails,
  getInventoryStatusHistory,
  InventoryItemDetails,
  InventoryStatusHistory,
} from "@/database/inventory-database";
import Barcode from "react-native-barcode-svg";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";


function formatPrice(paisa: number) {
  return `Rs. ${(paisa / 100).toLocaleString("en-PK")}`;
}

function formatStatus(status: string) {
  return status
    .replace("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(date: string) {
  if (!date) return "Not available";

  return new Date(date).toLocaleDateString("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getStatusColor(status: string, colors: ThemeColors) {
  switch (status) {
    case "in_stock":
      return { background: colors.successSoft, text: colors.success };
    case "sold":
      return { background: colors.surfaceSecondary, text: colors.text };
    case "damaged":
      return { background: colors.dangerSoft, text: colors.danger };
    case "returned":
      return { background: colors.warningSoft, text: colors.warning };
    default:
      return { background: colors.surfaceSecondary, text: colors.textSecondary };
  }
}

export default function InventoryDetailsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const { id } = useLocalSearchParams<{ id: string }>();

  const [item, setItem] = useState<InventoryItemDetails | null>(null);
  const [history, setHistory] = useState<InventoryStatusHistory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      if (!id) return;

      setItem(getInventoryItemDetails(id));
      setHistory(getInventoryStatusHistory(id));
    } catch (error) {
      console.error("Inventory details error:", error);
    } finally {
      setLoading(false);
    }
  }, [id]);

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!item) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <ArrowLeft size={23} color={colors.text} onPress={() => router.back()} />
          <Text style={styles.headerTitle}>Item Details</Text>
        </View>

        <View style={styles.center}>
          <Package size={38} color={colors.textTertiary} />
          <Text style={styles.emptyTitle}>Inventory item not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  const statusColor = getStatusColor(item.status, colors);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <ArrowLeft size={23} color={colors.text} onPress={() => router.back()} />
        <Text style={styles.headerTitle}>Item Details</Text>
        <View style={{ width: 23 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.productCard}>
          <View style={styles.productIcon}>
            <Package size={30} color={colors.primary} />
          </View>

          <Text style={styles.productName}>{item.product_name}</Text>
          <Text style={styles.modelNumber}>{item.model_number}</Text>

          <View
            style={[
              styles.statusBadge,
              { backgroundColor: statusColor.background },
            ]}
          >
            <Text style={[styles.statusText, { color: statusColor.text }]}>
              {formatStatus(item.status)}
            </Text>
          </View>
        </View>

        <View style={styles.barcodeCard}>
          <Text style={styles.barcodeTitle}>Product Barcode</Text>

          <View style={styles.barcodeWrapper}>
            <Barcode
              value={item.model_number}
              format="CODE128"
              height={75}
              maxWidth={280}
              singleBarWidth={2}
              lineColor="#000000"
              backgroundColor="#FFFFFF"
            />
          </View>

          <Text style={styles.barcodeValue}>{item.model_number}</Text>

          <Text style={styles.barcodeCaption}>
            Scan this barcode to identify the furniture item.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Product Information</Text>

          <View style={styles.infoCard}>
            <InfoRow label="Brand" value={item.brand || "Not specified"} />
            <InfoRow
              label="Material"
              value={item.material || "Not specified"}
            />
            <InfoRow label="Color" value={item.color || "Not specified"} />
            <InfoRow label="Model Number" value={item.model_number} />
            <InfoRow label="Added On" value={formatDate(item.created_at)} />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Purchase Information</Text>

          <View style={styles.infoCard}>
            <InfoRow label="Purchase Number" value={item.purchase_number} />
            <InfoRow
              label="Purchase Date"
              value={formatDate(item.purchase_date)}
            />
            <InfoRow
              label="Original Buying Price"
              value={formatPrice(item.unit_purchase_price_paisa)}
            />
            <InfoRow
              label="Allocated Extra Cost"
              value={formatPrice(item.allocated_extra_cost_paisa)}
            />
            <InfoRow
              label="Landed Unit Cost"
              value={formatPrice(item.landed_unit_cost_paisa)}
            />
            <InfoRow
              label="Inventory Cost"
              value={formatPrice(item.cost_price_paisa)}
              highlight
            />
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Status History</Text>
            <Clock size={18} color={colors.textSecondary} />
          </View>

          <View style={styles.infoCard}>
            {history.length > 0 ? (
              history.map((entry) => (
                <View key={entry.id} style={styles.historyItem}>
                  <View style={styles.historyDot} />
                  <View style={styles.historyContent}>
                    <Text style={styles.historyTitle}>
                      {formatStatus(entry.previous_status)} →{" "}
                      {formatStatus(entry.new_status)}
                    </Text>
                    <Text style={styles.historyDate}>
                      {formatDate(entry.created_at)}
                    </Text>

                    {entry.reason ? (
                      <Text style={styles.historyNote}>
                        Reason: {entry.reason}
                      </Text>
                    ) : null}

                    {entry.notes ? (
                      <Text style={styles.historyNote}>{entry.notes}</Text>
                    ) : null}
                  </View>
                </View>
              ))
            ) : (
              <Text style={styles.noHistory}>
                No status changes have been recorded.
              </Text>
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function InfoRow({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, highlight && styles.highlightValue]}>
        {value}
      </Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 15,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: colors.text,
  },
  content: {
    padding: 18,
    paddingBottom: 35,
  },
  productCard: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 22,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  productIcon: {
    width: 62,
    height: 62,
    borderRadius: 10,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 13,
  },
  productName: {
    fontSize: 19,
    fontWeight: "600",
    color: colors.text,
    textAlign: "center",
  },
  modelNumber: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 5,
  },
  statusBadge: {
    marginTop: 13,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "600",
  },
  section: {
    marginTop: 22,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
    marginBottom: 11,
  },
  sectionHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  infoCard: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: colors.border,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 12,
  },
  infoLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    flex: 1,
  },
  infoValue: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.text,
    textAlign: "right",
    flex: 1,
  },
  highlightValue: {
    color: colors.primary,
    fontWeight: "600",
  },
  historyItem: {
    flexDirection: "row",
    paddingVertical: 13,
    gap: 12,
  },
  historyDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.primary,
    marginTop: 4,
  },
  historyContent: {
    flex: 1,
  },
  historyTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.text,
  },
  historyDate: {
    fontSize: 11,
    color: colors.textTertiary,
    marginTop: 5,
  },
  historyNote: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 5,
  },
  noHistory: {
    fontSize: 12,
    color: colors.textSecondary,
    paddingVertical: 15,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  barcodeCard: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 18,
    marginTop: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },

  barcodeTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
    marginBottom: 15,
  },

  barcodeWrapper: {
    width: "100%",
    alignItems: "center",
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingVertical: 12,
  },

  barcodeValue: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
    letterSpacing: 2,
    marginTop: 10,
  },

  barcodeCaption: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 7,
    textAlign: "center",
  },
});
