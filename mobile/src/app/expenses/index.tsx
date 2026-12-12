import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";

import {
  ArrowLeft,
  BriefcaseBusiness,
  Calendar,
  CalendarDays,
  Check,
  Plus,
  ReceiptText,
  Save,
  UserRound,
  Wallet,
  X,
} from "lucide-react-native";

import { useTheme } from "@/theme/ThemeContext";

import {
  addExpense,
  getExpenseCategories,
  getExpenses,
  getExpenseSummary,
  type Expense,
  type ExpenseCategory,
  type ExpensePaymentMethod,
  type ExpenseSummary,
  type ExpenseType,
} from "@/services/expense-local";

import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";

type FilterType = "all" | "business" | "personal";

const EMPTY_SUMMARY: ExpenseSummary = {
  todayPaisa: 0,
  monthPaisa: 0,
  businessPaisa: 0,
  personalPaisa: 0,
};

function formatRupees(paisa: number): string {
  return Math.round(paisa / 100).toLocaleString("en-PK");
}

function formatDate(date: string): string {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return date;
  }

  return parsedDate.toLocaleDateString("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function paymentLabel(method: string): string {
  const methods: Record<string, string> = {
    cash: "Cash",
    bank_transfer: "Bank transfer",
    easypaisa: "Easypaisa",
    jazzcash: "JazzCash",
    other: "Other",
  };

  return methods[method] ?? method;
}

const PAYMENT_METHODS: {
  label: string;
  value: ExpensePaymentMethod;
}[] = [
  { label: "Cash", value: "cash" },
  { label: "Bank Transfer", value: "bank_transfer" },
  { label: "Easypaisa", value: "easypaisa" },
  { label: "JazzCash", value: "jazzcash" },
  { label: "Other", value: "other" },
];

export default function ExpensesScreen() {
  const { colors } = useTheme();
  const styles = createStyles(colors);

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<ExpenseSummary>(EMPTY_SUMMARY);
  const [filter, setFilter] = useState<FilterType>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add Expense popup state
  const [showAddModal, setShowAddModal] = useState(false);

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseType, setExpenseType] = useState<ExpenseType>("business");
  const [categoryId, setCategoryId] = useState("");
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [paymentMethod, setPaymentMethod] =
    useState<ExpensePaymentMethod>("cash");

  const [expenseDate, setExpenseDate] = useState(
    new Date().toISOString().slice(0, 10),
  );

  const [description, setDescription] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingCategories, setLoadingCategories] = useState(false);

  const loadExpenses = useCallback(() => {
    try {
      setError(null);
      setExpenses(getExpenses());
      setSummary(getExpenseSummary());
    } catch (err) {
      console.error("Failed to load expenses:", err);
      setError("Could not load expenses. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Load categories whenever the popup opens or expense type changes.
  useEffect(() => {
    if (!showAddModal) return;

    async function loadCategories() {
      try {
        setLoadingCategories(true);

        const result = await getExpenseCategories(expenseType);
        setCategories(result);

        setCategoryId((current) =>
          result.some((category) => category.id === current) ? current : "",
        );
      } catch (error) {
        console.error("Load expense categories error:", error);
        Alert.alert("Error", "Could not load expense categories.");
      } finally {
        setLoadingCategories(false);
      }
    }

    loadCategories();
  }, [showAddModal, expenseType]);

  // Reset the form when the popup closes.
  const closeAddModal = () => {
    if (saving) return;

    setShowAddModal(false);
    setTitle("");
    setAmount("");
    setExpenseType("business");
    setCategoryId("");
    setCategories([]);
    setPaymentMethod("cash");
    setExpenseDate(new Date().toISOString().slice(0, 10));
    setDescription("");
    setReferenceNumber("");
  };

  // Convert YYYY-MM-DD into a local Date object.
  const getExpenseDateValue = () => {
    const [year, month, day] = expenseDate.split("-").map(Number);

    const date = new Date(year, month - 1, day);

    return Number.isNaN(date.getTime()) ? new Date() : date;
  };

  const [showDatePicker, setShowDatePicker] = useState(false);

  // Handle date selection.
  const handleDateChange = (
    event: DateTimePickerEvent,
    selectedDate?: Date,
  ) => {
    // Close the picker on Android after selection or cancellation.
    if (Platform.OS === "android") {
      setShowDatePicker(false);
    }

    if (event.type === "set" && selectedDate) {
      const year = selectedDate.getFullYear();
      const month = String(selectedDate.getMonth() + 1).padStart(2, "0");
      const day = String(selectedDate.getDate()).padStart(2, "0");

      setExpenseDate(`${year}-${month}-${day}`);
    }
  };

  // Save expense locally.
  async function handleSaveExpense() {
    const cleanTitle = title.trim();
    const parsedAmount = Number(amount);

    if (!cleanTitle) {
      Alert.alert("Missing title", "Please enter an expense title.");
      return;
    }

    if (!amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      Alert.alert("Invalid amount", "Please enter a valid amount.");
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
      Alert.alert("Invalid date", "Please enter a date as YYYY-MM-DD.");
      return;
    }

    try {
      setSaving(true);

      await addExpense({
        title: cleanTitle,
        amount_paisa: Math.round(parsedAmount * 100),
        expense_type: expenseType,
        category_id: categoryId || null,
        expense_date: expenseDate,
        payment_method: paymentMethod,
        description: description.trim() || null,
        reference_number: referenceNumber.trim() || null,
      });

      setSaving(false);
      setShowAddModal(false);

      // Clear the form for the next expense.
      setTitle("");
      setAmount("");
      setExpenseType("business");
      setCategoryId("");
      setCategories([]);
      setPaymentMethod("cash");
      setExpenseDate(new Date().toISOString().slice(0, 10));
      setDescription("");
      setReferenceNumber("");

      // Refresh the list and summary immediately.
      loadExpenses();

      Alert.alert("Success", "Expense saved successfully.");
    } catch (error) {
      console.error("Save expense error:", error);

      Alert.alert(
        "Save failed",
        error instanceof Error ? error.message : "Could not save the expense.",
      );
    } finally {
      setSaving(false);
    }
  }

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadExpenses();
    }, [loadExpenses]),
  );

  const filteredExpenses = expenses.filter((expense) => {
    if (filter === "all") return true;
    return expense.expense_type === filter;
  });

  const handleAddExpense = () => {
    setShowAddModal(true);
  };

  const renderExpense = (expense: Expense) => {
    const isBusiness = expense.expense_type === "business";

    return (
      <Pressable
        key={expense.id}
        onPress={() =>
          router.push({
            pathname: "/expenses/[id]",
            params: { id: expense.id },
          })
        }
        style={({ pressed }) => [styles.expenseCard, pressed && styles.pressed]}
      >
        <View
          style={[
            styles.expenseIcon,
            {
              backgroundColor: isBusiness
                ? colors.surfaceSecondary
                : colors.surfaceSecondary,
            },
          ]}
        >
          {isBusiness ? (
            <BriefcaseBusiness size={21} color={colors.textSecondary} />
          ) : (
            <UserRound size={21} color={colors.textSecondary} />
          )}
        </View>

        <View style={styles.expenseDetails}>
          <Text
            style={[styles.expenseTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            {expense.title}
          </Text>

          <Text
            style={[styles.expenseSubtitle, { color: colors.textSecondary }]}
            numberOfLines={1}
          >
            {expense.category_name ??
              (isBusiness ? "Business expense" : "Personal expense")}
            {" · "}
            {formatDate(expense.expense_date)}
          </Text>

          <View style={styles.expenseMeta}>
            <Text style={[styles.paymentText, { color: colors.textSecondary }]}>
              {paymentLabel(expense.payment_method)}
            </Text>

            <View
              style={[
                styles.syncBadge,
                {
                  backgroundColor:
                    expense.sync_status === "synced"
                      ? colors.successSoft
                      : colors.warningSoft,
                },
              ]}
            >
              <Text
                style={{
                  color:
                    expense.sync_status === "synced"
                      ? colors.success
                      : colors.warning,
                  fontSize: 10,
                  fontWeight: "600",
                }}
              >
                {expense.sync_status === "synced" ? "Synced" : "Pending Sync"}
              </Text>
            </View>
          </View>
        </View>

        <Text style={[styles.expenseAmount, { color: colors.text }]}>
          Rs. {formatRupees(expense.amount_paisa)}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          hitSlop={10}
        >
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>

        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            Expenses
          </Text>
          <Text
            style={[styles.headerSubtitle, { color: colors.textSecondary }]}
          >
            Track your shop expenses
          </Text>
        </View>

        <Pressable
          onPress={handleAddExpense}
          style={[styles.addButton, { backgroundColor: colors.primary }]}
        >
          <Plus size={20} color={colors.onPrimary} />
          <Text style={styles.addButtonText}>Add</Text>
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={loadExpenses}
            tintColor={colors.primary}
          />
        }
      >
        {/* Summary cards */}
        <View style={styles.summarySection}>
          <View
            style={[styles.mainSummary, { backgroundColor: colors.primary }]}
          >
            <View style={styles.summaryTop}>
              <View style={styles.summaryIcon}>
                <Wallet size={21} color={colors.onPrimary} />
              </View>
              <Text style={styles.summaryLabel}>This month's expenses</Text>
            </View>

            <Text style={styles.mainAmount}>
              Rs. {formatRupees(summary.monthPaisa)}
            </Text>

            <View style={styles.todayRow}>
              <CalendarDays size={15} color={colors.onHeader} />
              <Text style={styles.todayText}>
                Today: Rs. {formatRupees(summary.todayPaisa)}
              </Text>
            </View>
          </View>

          <View style={styles.breakdownRow}>
            <View
              style={[
                styles.breakdownCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.breakdownHeader}>
                <BriefcaseBusiness size={17} color={colors.textSecondary} />
                <Text
                  style={[
                    styles.breakdownLabel,
                    { color: colors.textSecondary },
                  ]}
                >
                  Business
                </Text>
              </View>

              <Text
                style={[styles.breakdownAmount, { color: colors.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                Rs. {formatRupees(summary.businessPaisa)}
              </Text>
            </View>

            <View
              style={[
                styles.breakdownCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.breakdownHeader}>
                <UserRound size={17} color={colors.textSecondary} />
                <Text
                  style={[
                    styles.breakdownLabel,
                    { color: colors.textSecondary },
                  ]}
                >
                  Personal
                </Text>
              </View>

              <Text
                style={[styles.breakdownAmount, { color: colors.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                Rs. {formatRupees(summary.personalPaisa)}
              </Text>
            </View>
          </View>
        </View>

        {/* Expense history */}
        <View style={styles.historySection}>
          <View style={styles.historyHeader}>
            <View>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Expense history
              </Text>
              <Text
                style={[
                  styles.sectionSubtitle,
                  { color: colors.textSecondary },
                ]}
              >
                {filteredExpenses.length}{" "}
                {filteredExpenses.length === 1 ? "record" : "records"}
              </Text>
            </View>

            <ReceiptText size={21} color={colors.primary} />
          </View>

          {/* Filters */}
          <View
            style={[
              styles.filterContainer,
              { backgroundColor: colors.surfaceSecondary },
            ]}
          >
            {(
              [
                { value: "all", label: "All" },
                { value: "business", label: "Business" },
                { value: "personal", label: "Personal" },
              ] as const
            ).map((item) => {
              const selected = filter === item.value;

              return (
                <Pressable
                  key={item.value}
                  onPress={() => setFilter(item.value)}
                  style={[
                    styles.filterButton,
                    selected && {
                      backgroundColor: colors.surface,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      {
                        color: selected ? colors.primary : colors.textSecondary,
                        fontWeight: selected ? "700" : "500",
                      },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {loading ? (
            <View style={styles.emptyState}>
              <ActivityIndicator color={colors.primary} size="large" />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                Loading expenses...
              </Text>
            </View>
          ) : error ? (
            <View style={styles.emptyState}>
              <Text style={[styles.emptyText, { color: colors.danger }]}>
                {error}
              </Text>
              <Pressable onPress={loadExpenses}>
                <Text style={{ color: colors.primary, fontWeight: "600" }}>
                  Try again
                </Text>
              </Pressable>
            </View>
          ) : filteredExpenses.length === 0 ? (
            <View
              style={[
                styles.emptyState,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.emptyIcon,
                  { backgroundColor: colors.iconBackground },
                ]}
              >
                <ReceiptText size={30} color={colors.primary} />
              </View>

              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                No expenses yet
              </Text>

              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                Start recording your expenses to track where your money goes.
              </Text>

              <Pressable
                onPress={handleAddExpense}
                style={[
                  styles.emptyAddButton,
                  { backgroundColor: colors.primary },
                ]}
              >
                <Plus size={17} color={colors.onPrimary} />
                <Text style={styles.emptyAddText}>Add your first expense</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.expenseList}>
              {filteredExpenses.map(renderExpense)}
            </View>
          )}
        </View>

        <View style={{ height: 30 }} />
      </ScrollView>

      {/* Add Expense Popup */}
      <Modal
        visible={showAddModal}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={closeAddModal}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable style={styles.modalBackdrop} onPress={closeAddModal} />

          <View
            style={[
              styles.modalContainer,
              { backgroundColor: colors.background },
            ]}
          >
            {/* Modal Header */}
            <View
              style={[styles.modalHeader, { borderBottomColor: colors.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  Add Expense
                </Text>
                <Text
                  style={[
                    styles.modalSubtitle,
                    { color: colors.textSecondary },
                  ]}
                >
                  Record a new expense
                </Text>
              </View>

              <Pressable
                onPress={closeAddModal}
                disabled={saving}
                style={[
                  styles.closeButton,
                  { backgroundColor: colors.surfaceSecondary },
                ]}
              >
                <X size={21} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Text style={[styles.formSectionTitle, { color: colors.text }]}>
                Expense Information
              </Text>

              {/* Expense Title */}
              <Text style={[styles.formLabel, { color: colors.text }]}>
                Expense Title *
              </Text>

              <TextInput
                style={[
                  styles.formInput,
                  {
                    backgroundColor: colors.inputBackground,
                    color: colors.text,
                    borderColor: colors.border,
                  },
                ]}
                placeholder="e.g. Shop electricity bill"
                placeholderTextColor={colors.textSecondary}
                value={title}
                onChangeText={setTitle}
              />

              {/* Amount */}
              <Text style={[styles.formLabel, { color: colors.text }]}>
                Amount (Rs.) *
              </Text>

              <TextInput
                style={[
                  styles.formInput,
                  styles.modalAmountInput,
                  {
                    backgroundColor: colors.inputBackground,
                    color: colors.text,
                    borderColor: colors.border,
                  },
                ]}
                placeholder="0.00"
                placeholderTextColor={colors.textSecondary}
                keyboardType="decimal-pad"
                value={amount}
                onChangeText={(value) => {
                  if (/^\d*\.?\d{0,2}$/.test(value)) {
                    setAmount(value);
                  }
                }}
              />

              {/* Expense Type */}
              <Text style={[styles.formLabel, { color: colors.text }]}>
                Expense Type *
              </Text>

              <View style={styles.modalOptionRow}>
                {(["business", "personal"] as const).map((type) => {
                  const selected = expenseType === type;

                  return (
                    <Pressable
                      key={type}
                      onPress={() => {
                        setExpenseType(type);
                        setCategoryId("");
                      }}
                      style={[
                        styles.modalTypeButton,
                        {
                          backgroundColor: selected
                            ? colors.primary
                            : colors.surface,
                          borderColor: selected
                            ? colors.primary
                            : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: selected ? colors.onPrimary : colors.text,
                          fontWeight: "600",
                        }}
                      >
                        {type === "business" ? "Business" : "Personal"}
                      </Text>

                      {selected && <Check size={17} color={colors.onPrimary} />}
                    </Pressable>
                  );
                })}
              </View>

              {/* Category */}
              <Text style={[styles.formLabel, { color: colors.text }]}>
                Category
              </Text>

              {loadingCategories ? (
                <ActivityIndicator color={colors.primary} />
              ) : categories.length === 0 ? (
                <View
                  style={[
                    styles.modalInfoBox,
                    { backgroundColor: colors.surface },
                  ]}
                >
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    No categories available. You can save this expense without a
                    category.
                  </Text>
                </View>
              ) : (
                <View style={styles.modalCategoryContainer}>
                  {categories.map((category) => {
                    const selected = categoryId === category.id;

                    return (
                      <Pressable
                        key={category.id}
                        onPress={() =>
                          setCategoryId(selected ? "" : category.id)
                        }
                        style={[
                          styles.modalCategoryButton,
                          {
                            backgroundColor: selected
                              ? colors.primary
                              : colors.surface,
                            borderColor: selected
                              ? colors.primary
                              : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: selected ? colors.onPrimary : colors.text,
                            fontWeight: "500",
                            fontSize: 12,
                          }}
                        >
                          {category.category_name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {/* Expense Date */}
              <Text style={[styles.formLabel, { color: colors.text }]}>
                Expense Date *
              </Text>

              <Pressable
                onPress={() => setShowDatePicker((prev) => !prev)}
                style={[
                  styles.datePickerButton,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Calendar size={19} color={colors.primary} />

                <Text style={[styles.datePickerText, { color: colors.text }]}>
                  {getExpenseDateValue().toLocaleDateString("en-PK", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </Text>

                <Calendar size={17} color={colors.textSecondary} />
              </Pressable>

              {showDatePicker && (
                <DateTimePicker
                  value={getExpenseDateValue()}
                  mode="date"
                  display={Platform.OS === "ios" ? "spinner" : "default"}
                  maximumDate={new Date()}
                  onChange={handleDateChange}
                />
              )}

              {/* Payment Method */}
              <Text style={[styles.formLabel, { color: colors.text }]}>
                Payment Method *
              </Text>

              <View style={styles.modalPaymentContainer}>
                {PAYMENT_METHODS.map((method) => {
                  const selected = paymentMethod === method.value;

                  return (
                    <Pressable
                      key={method.value}
                      onPress={() => setPaymentMethod(method.value)}
                      style={[
                        styles.modalPaymentButton,
                        {
                          backgroundColor: selected
                            ? colors.primary
                            : colors.surface,
                          borderColor: selected
                            ? colors.primary
                            : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: selected ? colors.onPrimary : colors.text,
                          fontWeight: "500",
                          fontSize: 12,
                        }}
                      >
                        {method.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Reference Number */}
              <Text style={[styles.formLabel, { color: colors.text }]}>
                Reference Number (Optional)
              </Text>

              <TextInput
                style={[
                  styles.formInput,
                  {
                    backgroundColor: colors.inputBackground,
                    color: colors.text,
                    borderColor: colors.border,
                  },
                ]}
                placeholder="Transaction or receipt number"
                placeholderTextColor={colors.textSecondary}
                value={referenceNumber}
                onChangeText={setReferenceNumber}
              />

              {/* Description */}
              <Text style={[styles.formLabel, { color: colors.text }]}>
                Description (Optional)
              </Text>

              <TextInput
                style={[
                  styles.formInput,
                  styles.modalDescriptionInput,
                  {
                    backgroundColor: colors.inputBackground,
                    color: colors.text,
                    borderColor: colors.border,
                  },
                ]}
                placeholder="Additional expense details..."
                placeholderTextColor={colors.textSecondary}
                multiline
                textAlignVertical="top"
                value={description}
                onChangeText={setDescription}
              />

              {/* Save Button */}
              <Pressable
                onPress={handleSaveExpense}
                disabled={saving || loadingCategories}
                style={[
                  styles.modalSaveButton,
                  {
                    backgroundColor: colors.primary,
                    opacity: saving || loadingCategories ? 0.6 : 1,
                  },
                ]}
              >
                {saving ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <>
                    <Save size={18} color={colors.onPrimary} />
                    <Text style={styles.modalSaveText}>Save Expense</Text>
                  </>
                )}
              </Pressable>

              <Text
                style={[
                  styles.modalFooterText,
                  { color: colors.textSecondary },
                ]}
              >
                Your expense will be saved on this device and queued for sync.
              </Text>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

type ThemeColors = ReturnType<typeof useTheme>["colors"];

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    datePickerButton: {
      minHeight: 48,
      borderWidth: 1,
      borderRadius: 9,
      paddingHorizontal: 13,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },

    datePickerText: {
      flex: 1,
      fontSize: 14,
      marginLeft: 12,
      fontWeight: "500",
    },
    /* Add Expense Modal */
    modalOverlay: {
      flex: 1,
      justifyContent: "flex-end",
      backgroundColor: "rgba(0,0,0,0.45)",
    },

    modalBackdrop: {
      ...StyleSheet.absoluteFill,
    },

    modalContainer: {
      width: "100%",
      maxHeight: "90%",
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      overflow: "hidden",
    },

    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderBottomWidth: 1,
    },

    modalTitle: {
      fontSize: 19,
      fontWeight: "700",
    },

    modalSubtitle: {
      fontSize: 12,
      marginTop: 3,
    },

    closeButton: {
      width: 38,
      height: 38,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },

    modalContent: {
      paddingHorizontal: 20,
      paddingTop: 18,
      paddingBottom: 35,
    },

    formSectionTitle: {
      fontSize: 16,
      fontWeight: "700",
      marginBottom: 5,
    },

    formLabel: {
      fontSize: 13,
      fontWeight: "600",
      marginTop: 16,
      marginBottom: 8,
    },

    formInput: {
      minHeight: 46,
      borderWidth: 1,
      borderRadius: 9,
      paddingHorizontal: 13,
      fontSize: 14,
    },

    modalAmountInput: {
      fontSize: 19,
      fontWeight: "600",
    },

    modalOptionRow: {
      flexDirection: "row",
      gap: 10,
    },

    modalTypeButton: {
      flex: 1,
      minHeight: 46,
      borderWidth: 1,
      borderRadius: 9,
      paddingHorizontal: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },

    modalCategoryContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },

    modalCategoryButton: {
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },

    modalInfoBox: {
      padding: 13,
      borderRadius: 8,
    },

    modalDateWrapper: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },

    modalDateInput: {
      flex: 1,
    },

    modalPaymentContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },

    modalPaymentButton: {
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },

    modalDescriptionInput: {
      minHeight: 85,
      paddingTop: 12,
    },

    modalSaveButton: {
      minHeight: 50,
      borderRadius: 9,
      marginTop: 24,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 9,
    },

    modalSaveText: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: "600",
    },

    modalFooterText: {
      textAlign: "center",
      fontSize: 11,
      marginTop: 12,
    },
    container: {
      flex: 1,
    },

    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 16,
      gap: 12,
    },

    backButton: {
      width: 42,
      height: 42,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 8,
      backgroundColor: colors.surfaceSecondary,
    },

    headerTitle: {
      fontSize: 21,
      fontWeight: "700",
    },

    headerSubtitle: {
      fontSize: 12,
      marginTop: 3,
    },

    addButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
      paddingHorizontal: 13,
      height: 40,
      borderRadius: 8,
    },

    addButtonText: {
      color: colors.onPrimary,
      fontSize: 13,
      fontWeight: "600",
    },

    scrollContent: {
      paddingBottom: 24,
    },

    summarySection: {
      paddingHorizontal: 18,
      paddingTop: 4,
    },

    mainSummary: {
      padding: 20,
      borderRadius: 20,
    },

    summaryTop: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },

    summaryIcon: {
      width: 38,
      height: 38,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "rgba(255,255,255,0.16)",
    },

    summaryLabel: {
      color: colors.onHeader,
      fontSize: 13,
      fontWeight: "600",
    },

    mainAmount: {
      color: colors.onPrimary,
      fontSize: 30,
      fontWeight: "700",
      marginTop: 17,
    },

    todayRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      marginTop: 12,
    },

    todayText: {
      color: colors.onHeader,
      fontSize: 12,
      fontWeight: "500",
    },

    breakdownRow: {
      flexDirection: "row",
      gap: 10,
      marginTop: 12,
    },

    breakdownCard: {
      flex: 1,
      padding: 14,
      borderWidth: 1,
      borderRadius: 10,
    },

    breakdownHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
    },

    breakdownLabel: {
      fontSize: 12,
      fontWeight: "600",
    },

    breakdownAmount: {
      fontSize: 17,
      fontWeight: "700",
      marginTop: 12,
    },

    historySection: {
      paddingHorizontal: 18,
      marginTop: 28,
    },

    historyHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 15,
    },

    sectionTitle: {
      fontSize: 18,
      fontWeight: "700",
    },

    sectionSubtitle: {
      fontSize: 12,
      marginTop: 3,
    },

    filterContainer: {
      flexDirection: "row",
      padding: 4,
      borderRadius: 8,
      marginBottom: 14,
    },

    filterButton: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 10,
      borderRadius: 8,
    },

    filterText: {
      fontSize: 12,
    },

    expenseList: {
      gap: 10,
    },

    expenseCard: {
      flexDirection: "row",
      alignItems: "center",
      padding: 13,
      borderRadius: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 11,
    },

    expenseIcon: {
      width: 43,
      height: 43,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },

    expenseDetails: {
      flex: 1,
      minWidth: 0,
    },

    expenseTitle: {
      fontSize: 14,
      fontWeight: "600",
    },

    expenseSubtitle: {
      fontSize: 11,
      marginTop: 4,
    },

    expenseMeta: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      flexWrap: "wrap",
      marginTop: 7,
    },

    paymentText: {
      fontSize: 10,
    },

    syncBadge: {
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: 6,
    },

    expenseAmount: {
      fontSize: 13,
      fontWeight: "700",
      maxWidth: 105,
      textAlign: "right",
    },

    emptyState: {
      alignItems: "center",
      justifyContent: "center",
      padding: 25,
      borderRadius: 17,
      borderWidth: 1,
      gap: 10,
    },

    emptyIcon: {
      width: 62,
      height: 62,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 4,
    },

    emptyTitle: {
      fontSize: 16,
      fontWeight: "700",
    },

    emptyText: {
      fontSize: 12,
      textAlign: "center",
      lineHeight: 19,
    },

    emptyAddButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      paddingHorizontal: 15,
      paddingVertical: 11,
      borderRadius: 8,
      marginTop: 7,
    },

    emptyAddText: {
      color: colors.onPrimary,
      fontSize: 12,
      fontWeight: "600",
    },

    pressed: {
      opacity: 0.75,
    },
  });
