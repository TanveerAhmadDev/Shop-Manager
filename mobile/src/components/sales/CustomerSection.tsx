import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Check, Plus, Search, User, X } from "lucide-react-native";
import type { LocalCustomer } from "@/services/customer-local";
import { useTheme } from "@/theme/ThemeContext";

export type CustomerFormData = {
  customerMode: "new" | "existing";
  selectedCustomer: LocalCustomer | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerAddress: string;
};

type Props = {
  customers: LocalCustomer[];
  value: CustomerFormData;
  onChange: (value: CustomerFormData) => void;
};

export default function CustomerSection({ customers, value, onChange }: Props) {
  const [customerSearch, setCustomerSearch] = useState("");

  const { colors } = useTheme();
  const styles = createStyles(colors);

  const filteredCustomers = useMemo(() => {
    const query = customerSearch.trim().toLowerCase();
    if (!query) return [];

    return customers.filter((customer) =>
      [customer.name, customer.phone, customer.email]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(query)),
    );
  }, [customers, customerSearch]);

  function switchCustomerMode(mode: "new" | "existing") {
    onChange({
      customerMode: mode,
      selectedCustomer: null,
      customerName: "",
      customerPhone: "",
      customerEmail: "",
      customerAddress: "",
    });

    setCustomerSearch("");
  }

  function updateField(field: keyof CustomerFormData, fieldValue: string) {
    onChange({ ...value, [field]: fieldValue });
  }

  function selectCustomer(customer: LocalCustomer) {
    onChange({
      customerMode: "existing",
      selectedCustomer: customer,
      customerName: customer.name,
      customerPhone: customer.phone || "",
      customerEmail: customer.email || "",
      customerAddress: customer.address || "",
    });

    setCustomerSearch("");
  }

  function clearSelectedCustomer() {
    onChange({
      ...value,
      selectedCustomer: null,
      customerName: "",
      customerPhone: "",
      customerEmail: "",
      customerAddress: "",
    });
  }

  return (
    <View style={styles.section}>
      {/* Section heading */}
      <View style={styles.headingRow}>
        <View style={styles.iconBox}>
          <User size={19} color={colors.primary} />
        </View>

        <View style={styles.headingText}>
          <Text style={styles.sectionTitle}>Customer</Text>
          <Text style={styles.sectionSubtitle}>Who are you selling to?</Text>
        </View>
      </View>

      {/* Customer mode buttons */}
      <View style={styles.modeButtons}>
        <Pressable
          style={[
            styles.modeButton,
            value.customerMode === "new" && styles.modeButtonActive,
          ]}
          onPress={() => switchCustomerMode("new")}
        >
          <Plus
            size={15}
            color={
              value.customerMode === "new"
                ? colors.primary
                : colors.textSecondary
            }
          />

          <Text
            style={[
              styles.modeText,
              value.customerMode === "new" && styles.modeTextActive,
            ]}
          >
            New customer
          </Text>
        </Pressable>

        <Pressable
          style={[
            styles.modeButton,
            value.customerMode === "existing" && styles.modeButtonActive,
          ]}
          onPress={() => switchCustomerMode("existing")}
        >
          <User
            size={15}
            color={
              value.customerMode === "existing"
                ? colors.primary
                : colors.textSecondary
            }
          />

          <Text
            style={[
              styles.modeText,
              value.customerMode === "existing" && styles.modeTextActive,
            ]}
          >
            Existing
          </Text>
        </Pressable>
      </View>

      {/* Existing customer */}
      {value.customerMode === "existing" && (
        <>
          {value.selectedCustomer ? (
            <View style={styles.selectedCustomer}>
              <View style={styles.selectedIcon}>
                <Check size={18} color={colors.success} />
              </View>

              <View style={styles.customerInfo}>
                <Text style={styles.customerName}>
                  {value.selectedCustomer.name}
                </Text>

                <Text style={styles.customerDetails}>
                  {value.selectedCustomer.phone || "No phone number"}
                </Text>

                {!!value.selectedCustomer.email && (
                  <Text style={styles.customerDetails}>
                    {value.selectedCustomer.email}
                  </Text>
                )}
              </View>

              <Pressable
                onPress={clearSelectedCustomer}
                hitSlop={10}
                style={styles.changeButton}
              >
                <Text style={styles.changeText}>Change</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {/* Customer search */}
              <View style={styles.searchBox}>
                <Search size={18} color={colors.textSecondary} />

                <TextInput
                  style={styles.searchInput}
                  placeholder="Search name, phone or email"
                  value={customerSearch}
                  onChangeText={setCustomerSearch}
                  placeholderTextColor={colors.textSecondary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                />

                {!!customerSearch && (
                  <Pressable onPress={() => setCustomerSearch("")} hitSlop={10}>
                    <X size={18} color={colors.textSecondary} />
                  </Pressable>
                )}
              </View>

              {!customerSearch.trim() ? (
                <Text style={styles.helperText}>
                  Start typing to find a saved customer. {customers.length}{" "}
                  saved {customers.length === 1 ? "customer" : "customers"}.
                </Text>
              ) : (
                <View style={styles.resultsBox}>
                  {filteredCustomers.length === 0 ? (
                    <View style={styles.emptyState}>
                      <User size={22} color={colors.textSecondary} />

                      <Text style={styles.emptyTitle}>No customer found</Text>

                      <Text style={styles.emptyText}>
                        Try another name or phone number, or switch to New
                        customer.
                      </Text>
                    </View>
                  ) : (
                    filteredCustomers.slice(0, 30).map((customer) => (
                      <Pressable
                        key={customer.id}
                        style={styles.customerRow}
                        onPress={() => selectCustomer(customer)}
                      >
                        <View style={styles.avatar}>
                          <Text style={styles.avatarText}>
                            {customer.name.trim().charAt(0).toUpperCase()}
                          </Text>
                        </View>

                        <View style={styles.customerInfo}>
                          <Text style={styles.customerName}>
                            {customer.name}
                          </Text>

                          <Text style={styles.customerDetails}>
                            {customer.phone || "No phone number"}
                          </Text>
                        </View>

                        <Plus size={19} color={colors.primary} />
                      </Pressable>
                    ))
                  )}

                  {filteredCustomers.length > 30 && (
                    <Text style={styles.helperText}>
                      Showing first 30 matches. Refine your search.
                    </Text>
                  )}
                </View>
              )}
            </>
          )}
        </>
      )}

      {/* New customer form */}
      {value.customerMode === "new" && (
        <>
          <Text style={styles.helperText}>
            Customer details are optional for a walk-in sale.
          </Text>

          <Text style={styles.label}>Customer name</Text>
          <TextInput
            style={styles.input}
            placeholder="Walk-in Customer"
            value={value.customerName}
            onChangeText={(text) => updateField("customerName", text)}
            placeholderTextColor={colors.textSecondary}
            returnKeyType="next"
          />

          <Text style={styles.label}>Phone number</Text>
          <TextInput
            style={styles.input}
            placeholder="03XXXXXXXXX"
            keyboardType="phone-pad"
            value={value.customerPhone}
            onChangeText={(text) => updateField("customerPhone", text)}
            placeholderTextColor={colors.textSecondary}
            maxLength={13}
          />

          <Text style={styles.label}>Email (optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="customer@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            value={value.customerEmail}
            onChangeText={(text) => updateField("customerEmail", text)}
            placeholderTextColor={colors.textSecondary}
          />

          <Text style={styles.label}>Address (optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Customer address"
            value={value.customerAddress}
            onChangeText={(text) => updateField("customerAddress", text)}
            placeholderTextColor={colors.textSecondary}
          />
        </>
      )}
    </View>
  );
}

function createStyles(colors: any) {
  return StyleSheet.create({
    section: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 14,
    },

    headingRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 16,
    },

    iconBox: {
      width: 38,
      height: 38,
      borderRadius: 8,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },

    headingText: {
      marginLeft: 11,
      flex: 1,
    },

    sectionTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colors.text,
    },

    sectionSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 3,
    },

    modeButtons: {
      flexDirection: "row",
      gap: 9,
      marginBottom: 14,
    },

    modeButton: {
      flex: 1,
      minHeight: 43,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
      backgroundColor: colors.inputBackground,
    },

    modeButtonActive: {
      backgroundColor: colors.surfaceSecondary,
      borderColor: colors.primary,
    },

    modeText: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.textSecondary,
    },

    modeTextActive: {
      color: colors.primary,
    },

    helperText: {
      fontSize: 12,
      lineHeight: 18,
      color: colors.textSecondary,
      marginTop: 9,
    },

    label: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.textSecondary,
      marginTop: 13,
      marginBottom: 7,
    },

    input: {
      minHeight: 46,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      fontSize: 14,
      color: colors.text,
      backgroundColor: colors.inputBackground,
    },

    searchBox: {
      minHeight: 47,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 12,
      gap: 9,
      backgroundColor: colors.inputBackground,
    },

    searchInput: {
      flex: 1,
      minHeight: 45,
      fontSize: 13,
      color: colors.text,
    },

    resultsBox: {
      marginTop: 10,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 11,
      maxHeight: 260,
    },

    customerRow: {
      minHeight: 66,
      flexDirection: "row",
      alignItems: "center",
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 10,
    },

    avatar: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },

    avatarText: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.primary,
    },

    customerInfo: {
      flex: 1,
    },

    customerName: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
    },

    customerDetails: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 3,
    },

    selectedCustomer: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      padding: 12,
      borderRadius: 8,
      backgroundColor: colors.surfaceSecondary,
      borderWidth: 1,
      borderColor: colors.success,
    },

    selectedIcon: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },

    changeButton: {
      padding: 7,
    },

    changeText: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.primary,
    },

    emptyState: {
      alignItems: "center",
      paddingHorizontal: 12,
      paddingVertical: 22,
    },

    emptyTitle: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
      marginTop: 8,
    },

    emptyText: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 18,
      textAlign: "center",
      marginTop: 5,
    },
  });
}
