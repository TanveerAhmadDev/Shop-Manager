import { useMemo, useCallback, useState } from "react";
import { useFocusEffect, useLocalSearchParams, router } from "expo-router";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Mail,
  MapPin,
  Phone,
  Wallet,
  X,
} from "lucide-react-native";

import {
  getCustomerById,
  getCustomerSales,
  recordOfflineSalePayment,
  type Customer,
  type CustomerSale,
  type OfflinePaymentMethod,
} from "@/database/customer-database";

import { useTheme, type ThemeColors } from "@/theme/ThemeContext";
import { Platform } from "react-native";
import { Keyboard } from "react-native";

const paymentMethods: {
  label: string;
  value: OfflinePaymentMethod;
}[] = [
  { label: "Cash", value: "cash" },
  { label: "Bank", value: "bank_transfer" },
  { label: "Easypaisa", value: "easypaisa" },
  { label: "JazzCash", value: "jazzcash" },
  { label: "Other", value: "other" },
];

export default function CustomerDetailsScreen() {
  const { customerId } = useLocalSearchParams<{
    customerId: string;
  }>();

  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [sales, setSales] = useState<CustomerSale[]>([]);
  const [loading, setLoading] = useState(true);

  const [paymentModalVisible, setPaymentModalVisible] = useState(false);
  const [paymentSale, setPaymentSale] = useState<CustomerSale | null>(null);
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<OfflinePaymentMethod>("cash");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);

  const loadData = useCallback(() => {
    try {
      if (!customerId) {
        setCustomer(null);
        setSales([]);
        return;
      }

      const customerData = getCustomerById(customerId);

      setCustomer(customerData);
      setSales(customerData ? getCustomerSales(customerId) : []);
    } catch (error) {
      console.error("Failed to load customer details:", error);
      Alert.alert("Error", "Unable to load customer details.");
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadData();
    }, [loadData]),
  );

  const formatCurrency = (paisa: number) => {
    return `Rs. ${(paisa / 100).toLocaleString("en-PK", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatDate = (date: string) => {
    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return date;
    }

    return parsedDate.toLocaleDateString("en-PK", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const openPaymentModal = (sale: CustomerSale) => {
    setPaymentSale(sale);
    setAmount("");
    setPaymentMethod("cash");
    setReferenceNumber("");
    setNotes("");
    setPaymentModalVisible(true);
  };

  const closePaymentModal = () => {
    if (savingPayment) return;

    setPaymentModalVisible(false);
    setPaymentSale(null);
  };

  const handleReceivePayment = () => {
    if (!paymentSale) return;

    const trimmedAmount = amount.trim();

    if (!/^\d+(\.\d{1,2})?$/.test(trimmedAmount)) {
      Alert.alert("Invalid amount", "Enter a valid payment amount.");
      return;
    }

    const amountPaisa = Math.round(Number(trimmedAmount) * 100);

    if (!Number.isSafeInteger(amountPaisa) || amountPaisa <= 0) {
      Alert.alert(
        "Invalid amount",
        "Payment amount must be greater than zero.",
      );
      return;
    }

    if (amountPaisa > paymentSale.remaining_balance_paisa) {
      Alert.alert(
        "Amount too high",
        `The remaining balance is ${formatCurrency(
          paymentSale.remaining_balance_paisa,
        )}.`,
      );
      return;
    }

    try {
      setSavingPayment(true);

      recordOfflineSalePayment({
        saleId: paymentSale.id,
        amountPaisa,
        paymentMethod,
        referenceNumber,
        notes,
      });

      setPaymentModalVisible(false);
      setPaymentSale(null);
      loadData();

      Alert.alert(
        "Payment saved",
        "Payment has been saved on this device. It will sync when internet is available.",
      );
    } catch (error) {
      console.error("Failed to record payment:", error);

      Alert.alert(
        "Payment failed",
        error instanceof Error ? error.message : "Unable to record payment.",
      );
    } finally {
      setSavingPayment(false);
    }
  };

  const surface = colors.surface;
  const muted = colors.textSecondary;
  const border = colors.border;

  if (loading) {
    return (
      <SafeAreaView
        style={[
          styles.container,
          styles.center,
          { backgroundColor: colors.background },
        ]}
        edges={["top"]}
      >
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={{ color: muted, marginTop: 12 }}>Loading customer...</Text>
      </SafeAreaView>
    );
  }

  if (!customer) {
    return (
      <SafeAreaView
        style={[
          styles.container,
          styles.center,
          { backgroundColor: colors.background },
        ]}
        edges={["top"]}
      >
        <Text style={[styles.notFound, { color: colors.text }]}>
          Customer not found
        </Text>

        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={{ color: colors.primary, fontWeight: "600" }}>
            Go Back
          </Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const completedSales = sales.filter((sale) => sale.status === "completed");

  const totalSalesAmount = completedSales.reduce(
    (total, sale) => total + sale.total_amount_paisa,
    0,
  );

  const totalPaid = completedSales.reduce(
    (total, sale) => total + sale.paid_amount_paisa,
    0,
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={["top"]}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            style={[
              styles.backIcon,
              { backgroundColor: colors.iconBackground },
            ]}
          >
            <ArrowLeft size={21} color={colors.text} />
          </Pressable>

          <View style={styles.headerText}>
            <Text style={[styles.heading, { color: colors.text }]}>
              Customer Details
            </Text>
            <Text style={[styles.subtitle, { color: muted }]}>
              Customer account and sales ledger
            </Text>
          </View>
        </View>

        {/* Customer information */}
        <View
          style={[
            styles.customerCard,
            { backgroundColor: surface, borderColor: border },
          ]}
        >
          <View style={styles.customerHeading}>
            <View
              style={[
                styles.avatar,
                { backgroundColor: colors.iconBackground },
              ]}
            >
              <Text style={[styles.avatarText, { color: colors.primary }]}>
                {customer.name.trim().charAt(0).toUpperCase()}
              </Text>
            </View>

            <View style={styles.customerInfo}>
              <Text style={[styles.customerName, { color: colors.text }]}>
                {customer.name}
              </Text>
              <Text style={[styles.customerStatus, { color: muted }]}>
                {customer.sync_status === "synced"
                  ? "Synced customer"
                  : "Pending sync"}
              </Text>
            </View>
          </View>

          {customer.phone ? (
            <View style={styles.contactRow}>
              <Phone size={16} color={muted} />
              <Text style={[styles.contactText, { color: colors.text }]}>
                {customer.phone}
              </Text>
            </View>
          ) : null}

          {customer.email ? (
            <View style={styles.contactRow}>
              <Mail size={16} color={muted} />
              <Text style={[styles.contactText, { color: colors.text }]}>
                {customer.email}
              </Text>
            </View>
          ) : null}

          {customer.address ? (
            <View style={styles.contactRow}>
              <MapPin size={16} color={muted} />
              <Text style={[styles.contactText, { color: colors.text }]}>
                {customer.address}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Financial summary */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Account Summary
        </Text>

        <View style={styles.summaryGrid}>
          <View
            style={[
              styles.summaryCard,
              { backgroundColor: surface, borderColor: border },
            ]}
          >
            <View
              style={[
                styles.summaryIcon,
                { backgroundColor: colors.iconBackground },
              ]}
            >
              <CreditCard size={19} color={colors.primary} />
            </View>
            <Text style={[styles.summaryLabel, { color: muted }]}>
              Total Sales
            </Text>
            <Text style={[styles.summaryValue, { color: colors.text }]}>
              {formatCurrency(totalSalesAmount)}
            </Text>
          </View>

          <View
            style={[
              styles.summaryCard,
              { backgroundColor: surface, borderColor: border },
            ]}
          >
            <View
              style={[
                styles.summaryIcon,
                { backgroundColor: colors.iconBackground },
              ]}
            >
              <Wallet size={19} color={colors.primary} />
            </View>
            <Text style={[styles.summaryLabel, { color: muted }]}>
              Total Received
            </Text>
            <Text style={[styles.summaryValue, { color: colors.text }]}>
              {formatCurrency(totalPaid)}
            </Text>
          </View>

          <View
            style={[
              styles.summaryCard,
              styles.balanceCard,
              { backgroundColor: surface, borderColor: border },
            ]}
          >
            <View
              style={[
                styles.summaryIcon,
                { backgroundColor: colors.iconBackground },
              ]}
            >
              <Clock size={19} color={colors.primary} />
            </View>
            <Text style={[styles.summaryLabel, { color: muted }]}>
              Outstanding Balance
            </Text>
            <Text
              style={[
                styles.summaryValue,
                {
                  color:
                    customer.outstanding_balance_paisa > 0
                      ? colors.warning
                      : colors.success,
                },
              ]}
            >
              {formatCurrency(customer.outstanding_balance_paisa)}
            </Text>
          </View>
        </View>

        {/* Sales ledger */}
        <View style={styles.ledgerHeader}>
          <View>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Sales Ledger
            </Text>
            <Text style={[styles.ledgerSubtitle, { color: muted }]}>
              {sales.length} {sales.length === 1 ? "sale" : "sales"} recorded
            </Text>
          </View>
        </View>

        {sales.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: surface, borderColor: border },
            ]}
          >
            <CalendarDays size={30} color={muted} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              No sales yet
            </Text>
            <Text style={[styles.emptyText, { color: muted }]}>
              Sales made for this customer will appear here.
            </Text>
          </View>
        ) : (
          sales.map((sale) => {
            const isCompleted = sale.status === "completed";
            const hasBalance = sale.remaining_balance_paisa > 0;

            return (
              <View
                key={sale.id}
                style={[
                  styles.saleCard,
                  { backgroundColor: surface, borderColor: border },
                ]}
              >
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: "/sales/[id]",
                      params: { id: sale.id },
                    })
                  }
                  style={styles.saleMain}
                >
                  <View style={styles.saleTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.saleNumber, { color: colors.text }]}>
                        {sale.sale_number}
                      </Text>
                      <Text style={[styles.saleDate, { color: muted }]}>
                        {formatDate(sale.sale_date)}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor: isCompleted
                            ? colors.successSoft
                            : colors.warningSoft,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusText,
                          {
                            color: isCompleted
                              ? colors.success
                              : colors.warning,
                          },
                        ]}
                      >
                        {sale.status}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[styles.saleAmounts, { borderTopColor: border }]}
                  >
                    <View style={styles.amountColumn}>
                      <Text style={[styles.amountLabel, { color: muted }]}>
                        Total
                      </Text>
                      <Text
                        style={[styles.amountValue, { color: colors.text }]}
                      >
                        {formatCurrency(sale.total_amount_paisa)}
                      </Text>
                    </View>

                    <View style={styles.amountColumn}>
                      <Text style={[styles.amountLabel, { color: muted }]}>
                        Received
                      </Text>
                      <Text
                        style={[styles.amountValue, { color: colors.text }]}
                      >
                        {formatCurrency(sale.paid_amount_paisa)}
                      </Text>
                    </View>

                    <View style={styles.amountColumn}>
                      <Text style={[styles.amountLabel, { color: muted }]}>
                        Balance
                      </Text>
                      <Text
                        style={[
                          styles.amountValue,
                          {
                            color: hasBalance ? colors.warning : colors.success,
                          },
                        ]}
                      >
                        {formatCurrency(sale.remaining_balance_paisa)}
                      </Text>
                    </View>
                  </View>

                  <Text style={[styles.viewDetails, { color: colors.primary }]}>
                    View sale details
                  </Text>
                </Pressable>

                {isCompleted && hasBalance && (
                  <Pressable
                    onPress={() => openPaymentModal(sale)}
                    style={[
                      styles.receiveButton,
                      { backgroundColor: colors.primary },
                    ]}
                  >
                    <Wallet size={17} color={colors.onPrimary} />
                    <Text style={styles.receiveButtonText}>
                      Receive Payment
                    </Text>
                  </Pressable>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Receive Payment Modal */}
      <Modal
        visible={paymentModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          Keyboard.dismiss();
          closePaymentModal();
        }}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={styles.modalOverlay}>
            <Pressable
              style={styles.modalBackdrop}
              onPress={() => {
                Keyboard.dismiss();
                closePaymentModal();
              }}
            />

            <View
              style={[
                styles.modalContent,
                { backgroundColor: colors.background },
              ]}
            >
              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.modalHeader}>
                  <View>
                    <Text style={[styles.modalTitle, { color: colors.text }]}>
                      Receive Payment
                    </Text>
                    <Text style={[styles.modalSubtitle, { color: muted }]}>
                      {paymentSale?.sale_number ?? ""}
                    </Text>
                  </View>

                  <Pressable
                    onPress={closePaymentModal}
                    disabled={savingPayment}
                    style={[
                      styles.closeButton,
                      { backgroundColor: colors.iconBackground },
                    ]}
                  >
                    <X size={20} color={colors.text} />
                  </Pressable>
                </View>

                <Text style={[styles.balanceHint, { color: muted }]}>
                  Remaining balance
                </Text>

                <Text style={[styles.balanceAmount, { color: colors.text }]}>
                  {formatCurrency(paymentSale?.remaining_balance_paisa ?? 0)}
                </Text>

                <Text style={[styles.inputLabel, { color: colors.text }]}>
                  Payment Amount (Rs.)
                </Text>

                <TextInput
                  value={amount}
                  onChangeText={setAmount}
                  placeholder="Enter amount"
                  placeholderTextColor={muted}
                  keyboardType="decimal-pad"
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBackground,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />

                <Text style={[styles.inputLabel, { color: colors.text }]}>
                  Payment Method
                </Text>

                <View style={styles.methodContainer}>
                  {paymentMethods.map((method) => {
                    const selected = paymentMethod === method.value;

                    return (
                      <Pressable
                        key={method.value}
                        onPress={() => setPaymentMethod(method.value)}
                        style={[
                          styles.methodButton,
                          {
                            backgroundColor: selected
                              ? colors.primary
                              : colors.inputBackground,
                            borderColor: selected ? colors.primary : border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.methodText,
                            {
                              color: selected ? colors.onPrimary : colors.text,
                            },
                          ]}
                        >
                          {method.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.inputLabel, { color: colors.text }]}>
                  Reference Number (Optional)
                </Text>

                <TextInput
                  value={referenceNumber}
                  onChangeText={setReferenceNumber}
                  placeholder="Transaction/reference number"
                  placeholderTextColor={muted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBackground,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />

                <Text style={[styles.inputLabel, { color: colors.text }]}>
                  Notes (Optional)
                </Text>

                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="Add payment notes"
                  placeholderTextColor={muted}
                  multiline
                  textAlignVertical="top"
                  returnKeyType="done"
                  blurOnSubmit
                  onSubmitEditing={() => Keyboard.dismiss()}
                  style={[
                    styles.input,
                    styles.notesInput,
                    {
                      backgroundColor: colors.inputBackground,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />

                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    handleReceivePayment();
                  }}
                  disabled={savingPayment}
                  style={[
                    styles.saveButton,
                    {
                      backgroundColor: colors.primary,
                      opacity: savingPayment ? 0.7 : 1,
                    },
                  ]}
                >
                  {savingPayment ? (
                    <ActivityIndicator color={colors.onPrimary} />
                  ) : (
                    <>
                      <CheckCircle2 size={19} color={colors.onPrimary} />
                      <Text style={styles.saveButtonText}>Save Payment</Text>
                    </>
                  )}
                </Pressable>
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    center: {
      justifyContent: "center",
      alignItems: "center",
    },
    content: {
      padding: 18,
      paddingBottom: 35,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 20,
      gap: 12,
    },
    backIcon: {
      width: 42,
      height: 42,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    headerText: {
      flex: 1,
    },
    heading: {
      fontSize: 23,
      fontWeight: "700",
    },
    subtitle: {
      fontSize: 12,
      marginTop: 4,
    },
    customerCard: {
      borderWidth: 1,
      borderRadius: 17,
      padding: 16,
      marginBottom: 22,
      gap: 13,
    },
    customerHeading: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 3,
    },
    avatar: {
      width: 52,
      height: 52,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarText: {
      fontSize: 22,
      fontWeight: "700",
    },
    customerInfo: {
      flex: 1,
      marginLeft: 13,
    },
    customerName: {
      fontSize: 18,
      fontWeight: "700",
    },
    customerStatus: {
      fontSize: 11,
      marginTop: 5,
    },
    contactRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    contactText: {
      flex: 1,
      fontSize: 13,
    },
    sectionTitle: {
      fontSize: 17,
      fontWeight: "700",
      marginBottom: 12,
    },
    summaryGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      marginBottom: 24,
    },
    summaryCard: {
      flex: 1,
      minWidth: "46%",
      borderWidth: 1,
      borderRadius: 10,
      padding: 13,
    },
    balanceCard: {
      flexBasis: "100%",
    },
    summaryIcon: {
      width: 36,
      height: 36,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 10,
    },
    summaryLabel: {
      fontSize: 11,
    },
    summaryValue: {
      fontSize: 17,
      fontWeight: "700",
      marginTop: 5,
    },
    ledgerHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 12,
    },
    ledgerSubtitle: {
      fontSize: 11,
      marginTop: -7,
    },
    saleCard: {
      borderWidth: 1,
      borderRadius: 10,
      padding: 14,
      marginBottom: 12,
    },
    saleMain: {
      gap: 12,
    },
    saleTop: {
      flexDirection: "row",
      alignItems: "center",
    },
    saleNumber: {
      fontSize: 15,
      fontWeight: "700",
    },
    saleDate: {
      fontSize: 11,
      marginTop: 5,
    },
    statusBadge: {
      borderRadius: 8,
      paddingHorizontal: 9,
      paddingVertical: 5,
    },
    statusText: {
      fontSize: 10,
      fontWeight: "600",
      textTransform: "capitalize",
    },
    saleAmounts: {
      flexDirection: "row",
      borderTopWidth: 1,
      paddingTop: 12,
      gap: 5,
    },
    amountColumn: {
      flex: 1,
    },
    amountLabel: {
      fontSize: 10,
    },
    amountValue: {
      fontSize: 12,
      fontWeight: "700",
      marginTop: 5,
    },
    viewDetails: {
      fontSize: 12,
      fontWeight: "600",
    },
    receiveButton: {
      height: 43,
      borderRadius: 8,
      marginTop: 14,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    receiveButtonText: {
      color: colors.onPrimary,
      fontSize: 13,
      fontWeight: "600",
    },
    emptyCard: {
      borderWidth: 1,
      borderRadius: 10,
      padding: 25,
      alignItems: "center",
    },
    emptyTitle: {
      fontSize: 15,
      fontWeight: "700",
      marginTop: 12,
    },
    emptyText: {
      fontSize: 12,
      textAlign: "center",
      marginTop: 6,
    },
    notFound: {
      fontSize: 18,
      fontWeight: "700",
    },
    backButton: {
      marginTop: 15,
      padding: 12,
    },
    modalOverlay: {
      flex: 1,
      justifyContent: "flex-end",
    },
    modalBackdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.55)",
    },
    modalContent: {
      maxHeight: "92%",
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 20,
      paddingBottom: 25,
    },
    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 18,
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: "700",
    },
    modalSubtitle: {
      fontSize: 12,
      marginTop: 4,
    },
    closeButton: {
      width: 38,
      height: 38,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    balanceHint: {
      fontSize: 12,
    },
    balanceAmount: {
      fontSize: 23,
      fontWeight: "700",
      marginTop: 4,
      marginBottom: 10,
    },
    inputLabel: {
      fontSize: 12,
      fontWeight: "600",
      marginTop: 13,
      marginBottom: 7,
    },
    input: {
      height: 47,
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 13,
      fontSize: 14,
    },
    notesInput: {
      height: 70,
      paddingTop: 11,
    },
    methodContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    methodButton: {
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    methodText: {
      fontSize: 12,
      fontWeight: "600",
    },
    saveButton: {
      height: 49,
      borderRadius: 8,
      marginTop: 22,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    saveButtonText: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: "700",
    },
  });
