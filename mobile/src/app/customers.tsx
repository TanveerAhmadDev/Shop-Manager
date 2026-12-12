import { useMemo, useCallback, useState, useRef } from "react";
import { router, useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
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
  Check,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
  Wallet,
  X,
} from "lucide-react-native";

import {
  createCustomer,
  getCustomers,
  getCustomerSummary,
  type Customer,
} from "@/database/customer-database";

import { useTheme, type ThemeColors } from "@/theme/ThemeContext";
import { Animated } from "react-native";

type CustomerSummary = {
  totalCustomers: number;
  outstandingBalancePaisa: number;
};

export default function CustomersScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [summary, setSummary] = useState<CustomerSummary>({
    totalCustomers: 0,
    outstandingBalancePaisa: 0,
  });

  const [search, setSearch] = useState("");
  const [modalVisible, setModalVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");

  type CustomerFilter = "all" | "unpaid" | "paid" | "no_sales";

  const [activeFilter, setActiveFilter] = useState<CustomerFilter>("all");

  // Filter modal visibility and temporary selection.
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [draftFilter, setDraftFilter] = useState<CustomerFilter>("all");

  // Counts for each filter option.
  const [filterCounts, setFilterCounts] = useState({
    all: 0,
    unpaid: 0,
    paid: 0,
    no_sales: 0,
  });

  // Animation value for dragging the bottom sheet.
  const sheetTranslateY = useRef(new Animated.Value(0)).current;

  // Only the handle responds to dragging.
  const sheetPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,

      onMoveShouldSetPanResponder: (_, gesture) =>
        gesture.dy > 5 && Math.abs(gesture.dy) > Math.abs(gesture.dx),

      onPanResponderMove: (_, gesture) => {
        sheetTranslateY.setValue(Math.max(0, gesture.dy));
      },

      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 120 || gesture.vy > 0.9) {
          Animated.timing(sheetTranslateY, {
            toValue: 1000,
            duration: 220,
            useNativeDriver: true,
          }).start(() => {
            setShowFilterModal(false);
            sheetTranslateY.setValue(0);
          });
        } else {
          Animated.spring(sheetTranslateY, {
            toValue: 0,
            useNativeDriver: true,
            damping: 20,
            stiffness: 180,
          }).start();
        }
      },

      onPanResponderTerminate: () => {
        Animated.spring(sheetTranslateY, {
          toValue: 0,
          useNativeDriver: true,
        }).start();
      },
    }),
  ).current;

  const openFilterModal = () => {
    setDraftFilter(activeFilter);
    sheetTranslateY.setValue(0);
    setShowFilterModal(true);
  };

  const closeFilterModal = () => {
    setShowFilterModal(false);
    sheetTranslateY.setValue(0);
  };

  const applyFilter = () => {
    setActiveFilter(draftFilter);
    closeFilterModal();
  };

  const resetFilter = () => {
    setDraftFilter("all");
  };

  const loadData = useCallback(() => {
    try {
      setCustomers(getCustomers(search));
      setSummary(getCustomerSummary());
    } catch (error) {
      console.error("Failed to load customers:", error);
      Alert.alert("Error", "Unable to load customers.");
    }
  }, [search]);

  const filteredCustomers = useMemo(() => {
    switch (activeFilter) {
      case "unpaid":
        return customers.filter(
          (customer) => customer.outstanding_balance_paisa > 0,
        );

      case "paid":
        return customers.filter(
          (customer) =>
            customer.total_sales > 0 && customer.outstanding_balance_paisa <= 0,
        );

      case "no_sales":
        return customers.filter((customer) => customer.total_sales === 0);

      default:
        return customers;
    }
  }, [customers, activeFilter]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const formatCurrency = (paisa: number) => {
    const rupees = paisa / 100;

    return `Rs. ${rupees.toLocaleString("en-PK", {
      maximumFractionDigits: 0,
    })}`;
  };

  const resetForm = () => {
    setName("");
    setPhone("");
    setEmail("");
    setAddress("");
  };

  const handleAddCustomer = () => {
    if (!name.trim()) {
      Alert.alert("Required", "Please enter the customer name.");
      return;
    }

    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      Alert.alert("Invalid email", "Please enter a valid email address.");
      return;
    }

    try {
      setSaving(true);

      createCustomer({
        name,
        phone,
        email,
        address,
      });

      resetForm();
      setModalVisible(false);
      loadData();

      Alert.alert("Success", "Customer added successfully.");
    } catch (error) {
      console.error("Customer creation failed:", error);

      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Unable to add customer.",
      );
    } finally {
      setSaving(false);
    }
  };

  const openAddModal = () => {
    resetForm();
    setModalVisible(true);
  };

  const closeAddModal = () => {
    if (saving) return;

    setModalVisible(false);
    resetForm();
  };

  const surfaceColor = colors.surface;
  const borderColor = colors.border;
  const mutedColor = colors.textSecondary;

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={["top"]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        {/* Header */}
        <View style={styles.header}>
          <Pressable
            style={styles.backButton}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
          >
            <ArrowLeft size={20} color={colors.primary} />
          </Pressable>

          <View style={styles.headerText}>
            <Text style={[styles.heading, { color: colors.text }]}>
              Customers
            </Text>

            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Manage your shop customers
            </Text>
          </View>

          <Pressable
            onPress={openAddModal}
            accessibilityRole="button"
            accessibilityLabel="Add customer"
            style={({ pressed }) => [
              styles.addButton,
              { backgroundColor: colors.primary },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Plus size={18} color={colors.onPrimary} />
            <Text style={styles.addButtonText}>Add</Text>
          </Pressable>
        </View>

        {/* Summary */}
        <View style={styles.summaryRow}>
          <View
            style={[
              styles.summaryCard,
              {
                backgroundColor: surfaceColor,
                borderColor,
              },
            ]}
          >
            <View
              style={[
                styles.summaryIcon,
                { backgroundColor: colors.iconBackground },
              ]}
            >
              <Users size={20} color={colors.primary} />
            </View>

            <Text style={[styles.summaryLabel, { color: mutedColor }]}>
              Total Customers
            </Text>

            <Text style={[styles.summaryValue, { color: colors.text }]}>
              {summary.totalCustomers}
            </Text>
          </View>

          <View
            style={[
              styles.summaryCard,
              {
                backgroundColor: surfaceColor,
                borderColor,
              },
            ]}
          >
            <View
              style={[
                styles.summaryIcon,
                { backgroundColor: colors.iconBackground },
              ]}
            >
              <Wallet size={20} color={colors.primary} />
            </View>

            <Text style={[styles.summaryLabel, { color: mutedColor }]}>
              Outstanding Balance
            </Text>

            <Text
              style={[styles.summaryValue, { color: colors.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatCurrency(summary.outstandingBalancePaisa)}
            </Text>
          </View>
        </View>

        {/* Search and Filter */}
        <View
          style={[
            styles.searchContainer,
            {
              backgroundColor: colors.inputBackground,
              borderColor,
            },
          ]}
        >
          <Search size={20} color={mutedColor} />

          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search name, phone or email..."
            placeholderTextColor={mutedColor}
            style={[styles.searchInput, { color: colors.text }]}
          />

          {search.length > 0 && (
            <Pressable onPress={() => setSearch("")} hitSlop={8}>
              <X size={19} color={mutedColor} />
            </Pressable>
          )}

          <View
            style={{
              width: 1,
              height: 24,
              backgroundColor: colors.border,
              marginHorizontal: 4,
            }}
          />

          <Pressable
            onPress={openFilterModal}
            accessibilityRole="button"
            accessibilityLabel="Filter customers"
            style={styles.filterIconButton}
          >
            <SlidersHorizontal
              size={20}
              color={activeFilter !== "all" ? colors.primary : mutedColor}
            />

            {activeFilter !== "all" && (
              <View
                style={[
                  styles.filterActiveDot,
                  { backgroundColor: colors.primary },
                ]}
              />
            )}
          </Pressable>
        </View>

        {/* Customer list heading */}
        <View style={styles.listHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            All Customers
          </Text>

          <Text style={[styles.customerCount, { color: mutedColor }]}>
            {filteredCustomers.length} found
          </Text>
        </View>

        {/* Customer list */}
        {filteredCustomers.length === 0 ? (
          <View
            style={[
              styles.emptyContainer,
              {
                backgroundColor: surfaceColor,
                borderColor,
              },
            ]}
          >
            <View
              style={[
                styles.emptyIcon,
                { backgroundColor: colors.iconBackground },
              ]}
            >
              <Users size={30} color={colors.primary} />
            </View>

            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {search || activeFilter !== "all"
                ? "No matching customers"
                : "No customers yet"}
            </Text>

            <Text style={[styles.emptyDescription, { color: mutedColor }]}>
              {search || activeFilter !== "all"
                ? "Try another search or select a different filter."
                : "Add your first customer to keep their information organized."}
            </Text>

            {!search && activeFilter === "all" && (
              <Pressable
                onPress={openAddModal}
                style={[
                  styles.emptyButton,
                  { backgroundColor: colors.primary },
                ]}
              >
                <Plus size={18} color={colors.onPrimary} />
                <Text style={styles.emptyButtonText}>Add Customer</Text>
              </Pressable>
            )}
          </View>
        ) : (
          filteredCustomers.map((customer) => (
            <Pressable
              key={customer.id}
              onPress={() =>
                router.push({
                  pathname: "/customers/[customerId]",
                  params: { customerId: customer.id },
                })
              }
              style={[
                styles.customerCard,
                {
                  backgroundColor: surfaceColor,
                  borderColor,
                },
              ]}
            >
              {/* Customer name */}
              <View style={styles.customerTop}>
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
                  <Text
                    style={[styles.customerName, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {customer.name}
                  </Text>

                  <Text style={[styles.customerSales, { color: mutedColor }]}>
                    {customer.total_sales}{" "}
                    {customer.total_sales === 1 ? "sale" : "sales"}
                  </Text>
                </View>

                <View style={styles.balanceContainer}>
                  <Text style={[styles.balanceLabel, { color: mutedColor }]}>
                    Balance
                  </Text>

                  <Text
                    style={[
                      styles.balanceValue,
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

              {/* Contact details */}
              {(customer.phone || customer.email || customer.address) && (
                <View
                  style={[
                    styles.contactSection,
                    { borderTopColor: borderColor },
                  ]}
                >
                  {customer.phone && (
                    <View style={styles.contactRow}>
                      <Phone size={15} color={mutedColor} />
                      <Text
                        style={[
                          styles.contactText,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {customer.phone}
                      </Text>
                    </View>
                  )}

                  {customer.email && (
                    <View style={styles.contactRow}>
                      <Mail size={15} color={mutedColor} />
                      <Text
                        style={[
                          styles.contactText,
                          { color: colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {customer.email}
                      </Text>
                    </View>
                  )}

                  {customer.address && (
                    <View style={styles.contactRow}>
                      <MapPin size={15} color={mutedColor} />
                      <Text
                        style={[
                          styles.contactText,
                          { color: colors.textSecondary },
                        ]}
                        numberOfLines={2}
                      >
                        {customer.address}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {/* Local SQLite sync status */}
              <View style={styles.cardFooter}>
                <View
                  style={[
                    styles.syncDot,
                    {
                      backgroundColor:
                        customer.sync_status === "synced"
                          ? colors.successSolid
                          : "#D97706",
                    },
                  ]}
                />

                <Text style={[styles.syncText, { color: mutedColor }]}>
                  {customer.sync_status === "synced"
                    ? "Saved and synced"
                    : "Saved locally • Waiting to sync"}
                </Text>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>

      {/* Add Customer Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeAddModal}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable style={styles.modalBackdrop} onPress={closeAddModal} />

          <View
            style={[
              styles.modalContent,
              { backgroundColor: colors.background },
            ]}
          >
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  Add Customer
                </Text>

                <Text style={[styles.modalSubtitle, { color: mutedColor }]}>
                  Enter customer information
                </Text>
              </View>

              <Pressable
                onPress={closeAddModal}
                disabled={saving}
                style={[
                  styles.closeButton,
                  { backgroundColor: colors.iconBackground },
                ]}
              >
                <X size={20} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={[styles.inputLabel, { color: colors.text }]}>
                Customer Name *
              </Text>

              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Enter customer name"
                placeholderTextColor={mutedColor}
                style={[
                  styles.modalInput,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor,
                    color: colors.text,
                  },
                ]}
              />

              <Text style={[styles.inputLabel, { color: colors.text }]}>
                Phone Number
              </Text>

              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="03XX XXXXXXX"
                placeholderTextColor={mutedColor}
                keyboardType="phone-pad"
                style={[
                  styles.modalInput,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor,
                    color: colors.text,
                  },
                ]}
              />

              <Text style={[styles.inputLabel, { color: colors.text }]}>
                Email Address
              </Text>

              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="customer@example.com"
                placeholderTextColor={mutedColor}
                keyboardType="email-address"
                autoCapitalize="none"
                style={[
                  styles.modalInput,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor,
                    color: colors.text,
                  },
                ]}
              />

              <Text style={[styles.inputLabel, { color: colors.text }]}>
                Address
              </Text>

              <TextInput
                value={address}
                onChangeText={setAddress}
                placeholder="Enter customer address"
                placeholderTextColor={mutedColor}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                style={[
                  styles.modalInput,
                  styles.addressInput,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor,
                    color: colors.text,
                  },
                ]}
              />

              <Pressable
                onPress={handleAddCustomer}
                disabled={saving}
                style={[
                  styles.saveButton,
                  {
                    backgroundColor: colors.primary,
                    opacity: saving ? 0.7 : 1,
                  },
                ]}
              >
                {saving ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <>
                    <Plus size={19} color={colors.onPrimary} />
                    <Text style={styles.saveButtonText}>Save Customer</Text>
                  </>
                )}
              </Pressable>

              <View style={{ height: 20 }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Customer Filter Bottom Sheet */}
      <Modal
        visible={showFilterModal}
        transparent
        animationType="fade"
        statusBarTranslucent
        onShow={() => sheetTranslateY.setValue(0)}
        onRequestClose={closeFilterModal}
      >
        <View style={styles.filterModalOverlay}>
          {/* Background overlay */}
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeFilterModal}
          />

          {/* Animated bottom sheet */}
          <Animated.View
            style={[
              styles.filterModalContent,
              {
                backgroundColor: colors.background,
                transform: [{ translateY: sheetTranslateY }],
              },
            ]}
          >
            {/* Draggable handle */}
            <View
              {...sheetPanResponder.panHandlers}
              style={styles.dragHandleArea}
            >
              <View
                style={[styles.modalHandle, { backgroundColor: colors.border }]}
              />
            </View>

            {/* Header */}
            <View style={styles.filterModalHeader}>
              <View>
                <Text style={[styles.filterModalTitle, { color: colors.text }]}>
                  Customer Filters
                </Text>

                <Text
                  style={[
                    styles.filterModalSubtitle,
                    { color: colors.textSecondary },
                  ]}
                >
                  Choose which customers you want to see
                </Text>
              </View>

              <Pressable
                onPress={closeFilterModal}
                style={[
                  styles.modalCloseButton,
                  { backgroundColor: colors.iconBackground },
                ]}
              >
                <X size={19} color={colors.text} />
              </Pressable>
            </View>

            {/* Filter Options */}
            <View style={styles.filterOptions}>
              {[
                {
                  label: "All Customers",
                  subtitle: "Show every customer",
                  value: "all",
                },
                {
                  label: "Unpaid",
                  subtitle: "Customers with outstanding balance",
                  value: "unpaid",
                },
                {
                  label: "Paid",
                  subtitle: "Customers with no outstanding balance",
                  value: "paid",
                },
                {
                  label: "No Sales",
                  subtitle: "Customers who haven't made a purchase",
                  value: "no_sales",
                },
              ].map((filter) => {
                const selected = draftFilter === filter.value;

                const count = filterCounts[filter.value as CustomerFilter];

                return (
                  <Pressable
                    key={filter.value}
                    onPress={() =>
                      setDraftFilter(filter.value as CustomerFilter)
                    }
                    style={[
                      styles.filterOption,
                      {
                        backgroundColor: selected
                          ? colors.iconBackground
                          : colors.surface,
                        borderColor: selected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <View style={styles.filterOptionLeft}>
                      {/* Radio Button */}
                      <View
                        style={[
                          styles.radioOuter,
                          {
                            borderColor: selected
                              ? colors.primary
                              : colors.border,
                          },
                        ]}
                      >
                        {selected && (
                          <View
                            style={[
                              styles.radioInner,
                              { backgroundColor: colors.primary },
                            ]}
                          />
                        )}
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.filterOptionTitle,
                            { color: colors.text },
                          ]}
                        >
                          {filter.label}
                        </Text>

                        <Text
                          style={[
                            styles.filterOptionSubtitle,
                            { color: colors.textSecondary },
                          ]}
                        >
                          {filter.subtitle}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.filterOptionRight}>
                      <Text
                        style={[
                          styles.filterOptionCount,
                          {
                            color: selected
                              ? colors.primary
                              : colors.textSecondary,
                          },
                        ]}
                      >
                        {count}
                      </Text>

                      {selected && <Check size={17} color={colors.primary} />}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {/* Footer */}
            <View style={styles.filterModalFooter}>
              <Pressable
                onPress={resetFilter}
                style={[
                  styles.resetFilterButton,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                  },
                ]}
              >
                <Text style={[styles.resetFilterText, { color: colors.text }]}>
                  Reset
                </Text>
              </Pressable>

              <Pressable
                onPress={applyFilter}
                style={[
                  styles.doneFilterButton,
                  { backgroundColor: colors.primary },
                ]}
              >
                <Text style={styles.doneFilterText}>Done</Text>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    // Filter icon inside search bar
    filterIconButton: {
      width: 30,
      height: 34,
      alignItems: "center",
      justifyContent: "center",
    },

    filterActiveDot: {
      position: "absolute",
      width: 7,
      height: 7,
      borderRadius: 4,
      top: 3,
      right: 2,
    },

    // Filter bottom sheet
    filterModalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      justifyContent: "flex-end",
    },

    filterModalContent: {
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 28,
    },

    dragHandleArea: {
      alignItems: "center",
      paddingVertical: 8,
      marginBottom: 12,
    },

    modalHandle: {
      width: 38,
      height: 4,
      borderRadius: 4,
    },

    filterModalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 22,
    },

    filterModalTitle: {
      fontSize: 19,
      fontWeight: "700",
    },

    filterModalSubtitle: {
      fontSize: 12,
      marginTop: 4,
    },

    modalCloseButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
    },

    filterOptions: {
      gap: 10,
    },

    filterOption: {
      minHeight: 68,
      borderWidth: 1,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },

    filterOptionLeft: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },

    radioOuter: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 1.5,
      alignItems: "center",
      justifyContent: "center",
    },

    radioInner: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },

    filterOptionTitle: {
      fontSize: 14,
      fontWeight: "600",
    },

    filterOptionSubtitle: {
      fontSize: 11,
      marginTop: 4,
    },

    filterOptionRight: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },

    filterOptionCount: {
      fontSize: 13,
      fontWeight: "600",
    },

    filterModalFooter: {
      flexDirection: "row",
      gap: 10,
      marginTop: 24,
    },

    resetFilterButton: {
      flex: 1,
      height: 46,
      borderRadius: 10,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },

    resetFilterText: {
      fontSize: 14,
      fontWeight: "600",
    },

    doneFilterButton: {
      flex: 1,
      height: 46,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },

    doneFilterText: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: "600",
    },
    /* ---- Header ---- */
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      marginTop: 12,
      marginBottom: 22,
    },
    backButton: {
      width: 40,
      height: 40,
      borderRadius: 8,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },
    headerText: {
      flex: 1,
    },
    heading: {
      fontSize: 24,
      fontWeight: "600",
    },
    subtitle: {
      fontSize: 13,
      marginTop: 2,
    },
    addButton: {
      height: 42,
      paddingHorizontal: 14,
      borderRadius: 8,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
    addButtonText: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: "600",
    },
    filterContainer: {
      flexDirection: "row",
      gap: 9,
      paddingBottom: 20,
    },

    filterButton: {
      height: 36,
      paddingHorizontal: 15,
      borderRadius: 18,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },

    filterText: {
      fontSize: 13,
      fontWeight: "600",
    },
    container: {
      flex: 1,
    },
    scrollContent: {
      padding: 18,
      paddingBottom: 35,
    },
    summaryRow: {
      flexDirection: "row",
      gap: 12,
      marginBottom: 20,
    },
    summaryCard: {
      flex: 1,
      padding: 14,
      borderRadius: 10,
      borderWidth: 1,
      minHeight: 125,
    },
    summaryIcon: {
      width: 38,
      height: 38,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 12,
    },
    summaryLabel: {
      fontSize: 11,
      fontWeight: "500",
    },
    summaryValue: {
      fontSize: 19,
      fontWeight: "700",
      marginTop: 5,
    },
    searchContainer: {
      height: 50,
      borderRadius: 8,
      borderWidth: 1,
      paddingHorizontal: 14,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 24,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      height: "100%",
    },
    listHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 13,
    },
    sectionTitle: {
      fontSize: 17,
      fontWeight: "700",
    },
    customerCount: {
      fontSize: 12,
    },
    customerCard: {
      borderRadius: 10,
      borderWidth: 1,
      padding: 15,
      marginBottom: 12,
    },
    customerTop: {
      flexDirection: "row",
      alignItems: "center",
    },
    avatar: {
      width: 45,
      height: 45,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarText: {
      fontSize: 19,
      fontWeight: "700",
    },
    customerInfo: {
      flex: 1,
      marginLeft: 11,
      marginRight: 5,
    },
    customerName: {
      fontSize: 15,
      fontWeight: "600",
    },
    customerSales: {
      fontSize: 11,
      marginTop: 5,
    },
    balanceContainer: {
      alignItems: "flex-end",
      maxWidth: 125,
    },
    balanceLabel: {
      fontSize: 10,
    },
    balanceValue: {
      fontSize: 13,
      fontWeight: "700",
      marginTop: 5,
    },
    contactSection: {
      borderTopWidth: 1,
      marginTop: 14,
      paddingTop: 12,
      gap: 9,
    },
    contactRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
    },
    contactText: {
      fontSize: 12,
      flex: 1,
    },
    cardFooter: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 13,
      gap: 6,
    },
    syncDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    syncText: {
      fontSize: 10,
    },
    emptyContainer: {
      borderWidth: 1,
      borderRadius: 10,
      padding: 25,
      alignItems: "center",
      marginTop: 5,
    },
    emptyIcon: {
      width: 65,
      height: 65,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 15,
    },
    emptyTitle: {
      fontSize: 17,
      fontWeight: "700",
    },
    emptyDescription: {
      fontSize: 12,
      textAlign: "center",
      lineHeight: 19,
      marginTop: 8,
      maxWidth: 260,
    },
    emptyButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      paddingHorizontal: 17,
      paddingVertical: 11,
      borderRadius: 8,
      marginTop: 18,
    },
    emptyButtonText: {
      color: colors.onPrimary,
      fontSize: 13,
      fontWeight: "600",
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
      maxHeight: "90%",
      borderTopLeftRadius: 25,
      borderTopRightRadius: 25,
      paddingHorizontal: 20,
      paddingTop: 22,
      paddingBottom: 10,
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 22,
    },
    modalTitle: {
      fontSize: 21,
      fontWeight: "700",
    },
    modalSubtitle: {
      fontSize: 12,
      marginTop: 5,
    },
    closeButton: {
      width: 38,
      height: 38,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    inputLabel: {
      fontSize: 13,
      fontWeight: "600",
      marginBottom: 8,
      marginTop: 12,
    },
    modalInput: {
      height: 48,
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 13,
      fontSize: 14,
    },
    addressInput: {
      height: 85,
      paddingTop: 12,
    },
    saveButton: {
      height: 50,
      borderRadius: 8,
      marginTop: 23,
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
