import { useEffect, useState } from "react";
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
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Check, Trash2 } from "lucide-react-native";

import { useTheme } from "@/theme/ThemeContext";

import {
  deleteExpense,
  getExpenseById,
  getExpenseCategories,
  updateExpense,
  type Expense,
  type ExpenseCategory,
  type ExpensePaymentMethod,
  type ExpenseType,
} from "@/services/expense-local";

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

export default function ExpenseDetailsScreen() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [expense, setExpense] = useState<Expense | null>(null);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseType, setExpenseType] = useState<ExpenseType>("business");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [expenseDate, setExpenseDate] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<ExpensePaymentMethod>("cash");
  const [description, setDescription] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");

  function loadExpense() {
    try {
      if (!id) {
        setExpense(null);
        return;
      }

      const result = getExpenseById(id);

      if (!result) {
        setExpense(null);
        return;
      }

      setExpense(result);
      setTitle(result.title);
      setAmount((result.amount_paisa / 100).toFixed(2));
      setExpenseType(result.expense_type);
      setCategoryId(result.category_id);
      setExpenseDate(result.expense_date.slice(0, 10));
      setPaymentMethod(result.payment_method as ExpensePaymentMethod);
      setDescription(result.description ?? "");
      setReferenceNumber(result.reference_number ?? "");

      setCategories(getExpenseCategories(result.expense_type));
    } catch (error) {
      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Could not load expense.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadExpense();
  }, [id]);

  function changeExpenseType(type: ExpenseType) {
    setExpenseType(type);
    setCategoryId(null);

    try {
      setCategories(getExpenseCategories(type));
    } catch {
      setCategories([]);
    }
  }

  function handleSave() {
    const cleanTitle = title.trim();
    const parsedAmount = Number(amount);

    if (!cleanTitle) {
      Alert.alert("Required", "Please enter an expense title.");
      return;
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      Alert.alert("Invalid Amount", "Enter a valid expense amount.");
      return;
    }

    if (!expenseDate.trim()) {
      Alert.alert("Required", "Please enter an expense date.");
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
      Alert.alert("Invalid Date", "Use the date format YYYY-MM-DD.");
      return;
    }

    try {
      setSaving(true);

      updateExpense(expense!.id, {
        title: cleanTitle,
        amount_paisa: Math.round(parsedAmount * 100),
        expense_type: expenseType,
        category_id: categoryId,
        expense_date: expenseDate,
        payment_method: paymentMethod,
        description: description.trim() || null,
        reference_number: referenceNumber.trim() || null,
        created_by: expense!.created_by,
      });

      Alert.alert("Success", "Expense updated successfully.", [
        {
          text: "OK",
          onPress: () => router.back(),
        },
      ]);
    } catch (error) {
      Alert.alert(
        "Update Failed",
        error instanceof Error ? error.message : "Could not update expense.",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleDelete() {
    if (!expense) return;

    Alert.alert(
      "Delete Expense",
      "Are you sure you want to delete this expense? This action cannot be undone.",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            try {
              deleteExpense(expense.id);

              Alert.alert("Deleted", "Expense deleted successfully.", [
                {
                  text: "OK",
                  onPress: () => router.replace("/expenses"),
                },
              ]);
            } catch (error) {
              Alert.alert(
                "Delete Failed",
                error instanceof Error
                  ? error.message
                  : "Could not delete expense.",
              );
            }
          },
        },
      ],
    );
  }

  const styles = createStyles(colors);

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.secondaryText}>Loading expense...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!expense) {
    return (
      <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <ArrowLeft size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Expense Details</Text>
        </View>

        <View style={styles.center}>
          <Text style={styles.heading}>Expense not found</Text>
          <Text style={styles.secondaryText}>
            This expense may have been deleted.
          </Text>
          <Pressable
            style={styles.primaryButton}
            onPress={() => router.replace("/expenses")}
          >
            <Text style={styles.primaryButtonText}>Back to Expenses</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>

        <Text style={styles.headerTitle}>Expense Details</Text>

        <Pressable onPress={handleDelete} style={styles.deleteButton}>
          <Trash2 size={20} color={colors.danger} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.statusCard}>
          <View>
            <Text style={styles.secondaryText}>Sync Status</Text>
            <Text
              style={[
                styles.statusText,
                {
                  color:
                    expense.sync_status === "pending"
                      ? colors.danger
                      : colors.success,
                },
              ]}
            >
              {expense.sync_status === "pending" ? "Pending Sync" : "Synced"}
            </Text>
          </View>

          <View
            style={[
              styles.statusIcon,
              {
                backgroundColor:
                  expense.sync_status === "pending"
                    ? colors.iconBackground
                    : colors.surfaceSecondary,
              },
            ]}
          >
            <Check
              size={20}
              color={
                expense.sync_status === "pending"
                  ? colors.textSecondary
                  : colors.success
              }
            />
          </View>
        </View>

        <View style={styles.amountCard}>
          <Text style={styles.secondaryText}>Expense Amount</Text>
          <Text style={styles.amountText}>
            Rs.{" "}
            {((expense.amount_paisa || 0) / 100).toLocaleString("en-PK", {
              minimumFractionDigits: 2,
            })}
          </Text>
          <Text style={styles.secondaryText}>
            {expense.expense_type === "business"
              ? "Business Expense"
              : "Personal Expense"}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Expense Information</Text>

        <Text style={styles.label}>Expense Title *</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="Enter expense title"
          placeholderTextColor={colors.textSecondary}
        />

        <Text style={styles.label}>Amount (Rs.) *</Text>
        <TextInput
          style={styles.input}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="Enter amount"
          placeholderTextColor={colors.textSecondary}
        />

        <Text style={styles.label}>Expense Type *</Text>
        <View style={styles.optionRow}>
          {(["business", "personal"] as ExpenseType[]).map((type) => (
            <Pressable
              key={type}
              onPress={() => changeExpenseType(type)}
              style={[
                styles.optionButton,
                expenseType === type && styles.selectedOption,
              ]}
            >
              <Text
                style={[
                  styles.optionText,
                  expenseType === type && styles.selectedOptionText,
                ]}
              >
                {type === "business" ? "Business" : "Personal"}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Category</Text>
        {categories.length === 0 ? (
          <Text style={styles.secondaryText}>No categories available.</Text>
        ) : (
          <View style={styles.optionRow}>
            <Pressable
              onPress={() => setCategoryId(null)}
              style={[
                styles.optionButton,
                !categoryId && styles.selectedOption,
              ]}
            >
              <Text
                style={[
                  styles.optionText,
                  !categoryId && styles.selectedOptionText,
                ]}
              >
                None
              </Text>
            </Pressable>

            {categories.map((category) => (
              <Pressable
                key={category.id}
                onPress={() => setCategoryId(category.id)}
                style={[
                  styles.optionButton,
                  categoryId === category.id && styles.selectedOption,
                ]}
              >
                <Text
                  style={[
                    styles.optionText,
                    categoryId === category.id && styles.selectedOptionText,
                  ]}
                >
                  {category.category_name}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        <Text style={styles.label}>Expense Date *</Text>
        <TextInput
          style={styles.input}
          value={expenseDate}
          onChangeText={setExpenseDate}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={colors.textSecondary}
        />

        <Text style={styles.label}>Payment Method *</Text>
        <View style={styles.optionRow}>
          {PAYMENT_METHODS.map((method) => (
            <Pressable
              key={method.value}
              onPress={() => setPaymentMethod(method.value)}
              style={[
                styles.optionButton,
                paymentMethod === method.value && styles.selectedOption,
              ]}
            >
              <Text
                style={[
                  styles.optionText,
                  paymentMethod === method.value && styles.selectedOptionText,
                ]}
              >
                {method.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Reference Number</Text>
        <TextInput
          style={styles.input}
          value={referenceNumber}
          onChangeText={setReferenceNumber}
          placeholder="Optional reference number"
          placeholderTextColor={colors.textSecondary}
        />

        <Text style={styles.label}>Description</Text>
        <TextInput
          style={[styles.input, styles.multilineInput]}
          value={description}
          onChangeText={setDescription}
          placeholder="Additional details..."
          placeholderTextColor={colors.textSecondary}
          multiline
          textAlignVertical="top"
        />

        <View style={styles.metadata}>
          <Text style={styles.secondaryText}>
            Created: {expense.created_at || "Not available"}
          </Text>
          <Text style={styles.secondaryText}>Expense ID: {expense.id}</Text>
        </View>

        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={[styles.primaryButton, saving && styles.disabledButton]}
        >
          {saving ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <>
              <Check size={19} color={colors.onPrimary} />
              <Text style={styles.primaryButtonText}>Save Changes</Text>
            </>
          )}
        </Pressable>

        <Pressable onPress={handleDelete} style={styles.deleteTextButton}>
          <Trash2 size={18} color={colors.danger} />
          <Text style={styles.deleteText}>Delete Expense</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: ReturnType<typeof useTheme>["colors"]) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    backButton: {
      width: 40,
      height: 40,
      alignItems: "center",
      justifyContent: "center",
    },
    headerTitle: {
      flex: 1,
      fontSize: 18,
      fontWeight: "600",
      color: colors.text,
      marginLeft: 8,
    },
    deleteButton: {
      width: 40,
      height: 40,
      alignItems: "center",
      justifyContent: "center",
    },
    content: {
      padding: 16,
      paddingBottom: 36,
    },
    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 24,
      gap: 12,
    },
    statusCard: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      padding: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 14,
    },
    statusText: {
      fontSize: 15,
      fontWeight: "600",
      marginTop: 5,
    },
    statusIcon: {
      width: 42,
      height: 42,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    amountCard: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      padding: 20,
      alignItems: "center",
      marginBottom: 24,
    },
    amountText: {
      fontSize: 29,
      fontWeight: "700",
      color: colors.text,
      marginVertical: 8,
    },
    sectionTitle: {
      fontSize: 17,
      fontWeight: "600",
      color: colors.text,
      marginBottom: 16,
    },
    label: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.textSecondary,
      marginBottom: 8,
      marginTop: 14,
    },
    input: {
      backgroundColor: colors.inputBackground,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 14,
      paddingVertical: 13,
      color: colors.text,
      fontSize: 15,
    },
    multilineInput: {
      minHeight: 100,
    },
    optionRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    optionButton: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    selectedOption: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    optionText: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
    },
    selectedOptionText: {
      color: colors.onPrimary,
    },
    secondaryText: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    heading: {
      fontSize: 19,
      fontWeight: "600",
      color: colors.text,
    },
    metadata: {
      marginTop: 22,
      gap: 7,
    },
    primaryButton: {
      backgroundColor: colors.primary,
      borderRadius: 8,
      paddingVertical: 15,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: 9,
      marginTop: 24,
    },
    primaryButtonText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: "600",
    },
    disabledButton: {
      opacity: 0.6,
    },
    deleteTextButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingVertical: 18,
    },
    deleteText: {
      color: colors.danger,
      fontWeight: "600",
      fontSize: 14,
    },
  });
}
