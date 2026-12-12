import { useMemo, useCallback, useState } from "react";
import { useLocalSearchParams, router, useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { ArrowLeft, FileText, Printer, Share2 } from "lucide-react-native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";

import SaleInvoice from "@/components/sales/SaleInvoice";
import {
  getSaleDetails,
  type CompleteSaleDetails,
} from "@/services/sale-details-local";
import { getShop } from "@/database/database";
import { buildSaleInvoiceHtml } from "@/services/sale-invoice-html";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";

type Action = "print" | "share";

export default function SaleInvoiceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();

  const [details, setDetails] = useState<CompleteSaleDetails | null>(null);
  const [shop, setShop] = useState<ReturnType<typeof getShop>>(null);

  // True only for the first load, so coming back to the screen never
  // flashes a full-screen spinner.
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<Action | null>(null);

  const loadInvoice = useCallback(() => {
    try {
      if (!id) {
        setDetails(null);
        return;
      }

      setDetails(getSaleDetails(id));
      setShop(getShop());
    } catch (error) {
      console.error("Error loading invoice:", error);
      setDetails(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      loadInvoice();
    }, [loadInvoice]),
  );

  if (loading) {
    return (
      <SafeAreaView
        style={[styles.center, { backgroundColor: colors.background }]}
      >
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
          Loading invoice...
        </Text>
      </SafeAreaView>
    );
  }

  if (!details || !shop) {
    return (
      <SafeAreaView
        style={[styles.center, { backgroundColor: colors.background }]}
      >
        <View
          style={[styles.errorIcon, { backgroundColor: colors.iconBackground }]}
        >
          <FileText size={30} color={colors.textSecondary} />
        </View>

        <Text style={[styles.errorTitle, { color: colors.text }]}>
          Invoice could not be loaded
        </Text>
        <Text style={[styles.errorText, { color: colors.textSecondary }]}>
          This sale may have been removed, or something went wrong while opening
          it.
        </Text>

        <View style={styles.errorActions}>
          <Pressable
            style={[styles.outlineButton, { borderColor: colors.border }]}
            onPress={() => router.back()}
          >
            <Text style={[styles.outlineButtonText, { color: colors.text }]}>
              Go back
            </Text>
          </Pressable>

          <Pressable
            style={[styles.primaryButton, { backgroundColor: colors.primary }]}
            onPress={() => {
              setLoading(true);
              loadInvoice();
            }}
          >
            <Text style={styles.primaryButtonText}>Try again</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const shopInfo = {
    shop_name: shop.shop_name,
    owner_name: shop.owner_name,
    phone: shop.phone,
    address: shop.address,
  };

  // Print the invoice with the system print dialog
  const handlePrint = async () => {
    if (busy) return;

    try {
      setBusy("print");
      await Print.printAsync({ html: buildSaleInvoiceHtml(details, shopInfo) });
    } catch (error) {
      // Closing the print dialog is not an error
      const message = error instanceof Error ? error.message : "";
      if (/cancel|did not complete/i.test(message)) return;

      console.error("Invoice print error:", error);
      Alert.alert("Error", "Unable to print the invoice.");
    } finally {
      setBusy(null);
    }
  };

  // Create a PDF and open the share sheet (save to Files, WhatsApp, etc.)
  const handleSharePDF = async () => {
    if (busy) return;

    try {
      setBusy("share");

      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert(
          "Sharing unavailable",
          "Your device does not support file sharing.",
        );
        return;
      }

      // printToFileAsync already writes a PDF file, so use it directly
      // instead of asking for base64 and writing a second copy.
      const result = await Print.printToFileAsync({
        html: buildSaleInvoiceHtml(details, shopInfo),
      });

      // Sale numbers may contain characters that are not safe in file names
      const safeName = details.sale.sale_number.replace(/[^\w.-]+/g, "-");
      const destination = `${FileSystem.cacheDirectory}Invoice-${safeName}.pdf`;

      await FileSystem.deleteAsync(destination, { idempotent: true });
      await FileSystem.copyAsync({ from: result.uri, to: destination });

      await Sharing.shareAsync(destination, {
        mimeType: "application/pdf",
        dialogTitle: "Share Sale Invoice",
        UTI: "com.adobe.pdf",
      });
    } catch (error) {
      console.error("Invoice PDF error:", error);
      Alert.alert("Error", "Unable to generate or share invoice PDF.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={["top", "left", "right"]}
    >
      {/* Header */}
      <View
        style={[
          styles.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}
      >
        <Pressable
          style={[styles.backIcon, { backgroundColor: colors.background }]}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={8}
        >
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>

        <View style={styles.headerText}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            Invoice
          </Text>
          <Text
            style={[styles.headerSubtitle, { color: colors.textSecondary }]}
          >
            {details.sale.sale_number}
          </Text>
        </View>
      </View>

      {/* Invoice preview */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <SaleInvoice details={details} shop={shopInfo} />
      </ScrollView>

      {/* Actions stay in reach at the bottom */}
      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <Pressable
          style={[
            styles.outlineButton,
            styles.footerButton,
            { borderColor: colors.primary },
            busy !== null && styles.disabled,
          ]}
          onPress={handlePrint}
          disabled={busy !== null}
          accessibilityRole="button"
          accessibilityLabel="Print invoice"
        >
          {busy === "print" ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <>
              <Printer size={18} color={colors.primary} />
              <Text
                style={[styles.outlineButtonText, { color: colors.primary }]}
              >
                Print
              </Text>
            </>
          )}
        </Pressable>

        <Pressable
          style={[
            styles.primaryButton,
            styles.footerButton,
            styles.shareButton,
            { backgroundColor: colors.primary },
            busy !== null && styles.disabled,
          ]}
          onPress={handleSharePDF}
          disabled={busy !== null}
          accessibilityRole="button"
          accessibilityLabel="Share invoice as PDF"
        >
          {busy === "share" ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <>
              <Share2 size={18} color={colors.onPrimary} />
              <Text style={styles.primaryButtonText}>Share PDF</Text>
            </>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1 },

    center: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 24,
    },
    loadingText: { marginTop: 12 },

    /* Error state */
    errorIcon: {
      width: 64,
      height: 64,
      borderRadius: 32,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 16,
    },
    errorTitle: { fontSize: 17, fontWeight: "600" },
    errorText: {
      fontSize: 13,
      lineHeight: 20,
      textAlign: "center",
      marginTop: 8,
      marginBottom: 22,
    },
    errorActions: { flexDirection: "row", gap: 10 },

    /* Header */
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
    },
    backIcon: {
      width: 42,
      height: 42,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    headerText: { flex: 1 },
    headerTitle: { fontSize: 18, fontWeight: "600" },
    headerSubtitle: { fontSize: 12, marginTop: 2 },

    /* Content */
    scrollView: { flex: 1 },
    content: { padding: 16, paddingBottom: 24 },

    /* Footer */
    footer: {
      flexDirection: "row",
      gap: 10,
      paddingHorizontal: 16,
      paddingTop: 12,
      borderTopWidth: 1,
    },
    footerButton: { flex: 1, minHeight: 50 },
    shareButton: { flex: 1.4 },
    disabled: { opacity: 0.6 },

    /* Buttons */
    primaryButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingHorizontal: 22,
      paddingVertical: 12,
      borderRadius: 8,
    },
    primaryButtonText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: "600",
    },
    outlineButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingHorizontal: 22,
      paddingVertical: 12,
      borderRadius: 8,
      borderWidth: 1.5,
    },
    outlineButtonText: { fontSize: 15, fontWeight: "600" },
  });
