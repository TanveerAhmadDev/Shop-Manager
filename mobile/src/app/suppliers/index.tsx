import { router, useFocusEffect } from "expo-router";
import {
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Truck,
  X,
  ArrowLeft,
  ChevronRight,
  FileText,
} from "lucide-react-native";
import { memo, useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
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
import { SafeAreaView } from "react-native-safe-area-context";

import ScrollToTopButton from "@/components/ScrollToTopButton";
import {
  addLocalSupplier,
  getLocalSuppliers,
  getShop,
  type LocalSupplier,
} from "@/database/database";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";

type Styles = ReturnType<typeof createStyles>;

const elevation = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  android: { elevation: 2 },
  default: {},
});

/* -------------------------------------------------------------------------- */
/*  Supplier card                                                              */
/* -------------------------------------------------------------------------- */

const SupplierCard = memo(function SupplierCard({
  supplier,
  colors,
  styles,
}: {
  supplier: LocalSupplier;
  colors: ThemeColors;
  styles: Styles;
}) {
  const synced = supplier.sync_status === "synced";
  const hasContact = !!(supplier.phone || supplier.email || supplier.address);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${supplier.supplier_name}, ${synced ? "synced" : "waiting to sync"}`}
      accessibilityHint="Opens supplier details"
      android_ripple={{ color: colors.border }}
      onPress={() =>
        router.push({
          pathname: "/suppliers/[id]",
          params: { id: supplier.id },
        })
      }
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && Platform.OS === "ios" && styles.pressed,
      ]}
    >
      <View style={styles.cardTop}>
        <View
          style={[styles.avatar, { backgroundColor: colors.iconBackground }]}
        >
          <Text style={[styles.avatarText, { color: colors.primary }]}>
            {supplier.supplier_name.trim().charAt(0).toUpperCase()}
          </Text>
        </View>

        <View style={styles.flexShrink}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
            {supplier.supplier_name}
          </Text>
          <View style={styles.syncRow}>
            <View
              style={[
                styles.syncDot,
                {
                  backgroundColor: synced
                    ? colors.successSolid
                    : colors.warning,
                },
              ]}
            />
            <Text style={[styles.caption, { color: colors.textSecondary }]}>
              {synced ? "Synced" : "Waiting to sync"}
            </Text>
          </View>
        </View>

        <ChevronRight size={18} color={colors.textSecondary} />
      </View>

      {hasContact ? (
        <View style={[styles.contacts, { borderTopColor: colors.border }]}>
          {supplier.phone ? (
            <View style={styles.contactRow}>
              <Phone size={15} color={colors.textSecondary} />
              <Text style={[styles.contactText, { color: colors.text }]}>
                {supplier.phone}
              </Text>
            </View>
          ) : null}

          {supplier.email ? (
            <View style={styles.contactRow}>
              <Mail size={15} color={colors.textSecondary} />
              <Text
                style={[styles.contactText, { color: colors.text }]}
                numberOfLines={1}
              >
                {supplier.email}
              </Text>
            </View>
          ) : null}

          {supplier.address ? (
            <View style={styles.contactRow}>
              <MapPin size={15} color={colors.textSecondary} />
              <Text
                style={[styles.contactText, { color: colors.text }]}
                numberOfLines={2}
              >
                {supplier.address}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
});

/* -------------------------------------------------------------------------- */
/*  Screen                                                                     */
/* -------------------------------------------------------------------------- */

export default function SuppliersScreen() {
  const [modalVisible, setModalVisible] = useState(false);
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [suppliers, setSuppliers] = useState<LocalSupplier[]>([]);
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const borderColor = colors.border;
  const mutedColor = colors.textSecondary;

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setNotes("");
  };

  const closeAddModal = () => {
    if (saving) return;

    setModalVisible(false);
    resetForm();
  };

  const listRef = useRef<FlatList<LocalSupplier>>(null);

  const loadData = useCallback(() => {
    try {
      const shop = getShop();

      if (!shop) {
        setSuppliers([]);
        return;
      }

      const allSuppliers = getLocalSuppliers(shop.id);
      const searchText = search.trim().toLowerCase();

      const filteredSuppliers = allSuppliers.filter((supplier) => {
        return (
          supplier.supplier_name.toLowerCase().includes(searchText) ||
          (supplier.phone || "").toLowerCase().includes(searchText) ||
          (supplier.email || "").toLowerCase().includes(searchText)
        );
      });

      setSuppliers(filteredSuppliers);
    } catch (error) {
      console.error("Failed to load suppliers:", error);
      Alert.alert("Couldn't load suppliers", "Please try again.");
    }
  }, [search]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
    setTimeout(() => setRefreshing(false), 400);
  }, [loadData]);

  const handleSaveSupplier = () => {
    if (saving) return;

    // Supplier name is required.
    if (!name.trim()) {
      Alert.alert("Required", "Please enter the supplier name.");
      return;
    }

    // Validate email if provided.
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      Alert.alert("Invalid email", "Please enter a valid email address.");
      return;
    }

    const shop = getShop();

    if (!shop) {
      Alert.alert("Error", "Local shop not found. Please log in again.");
      return;
    }

    try {
      setSaving(true);

      // Save supplier locally.
      // addLocalSupplier also creates a pending sync_queue entry.
      addLocalSupplier(shop.id, {
        supplier_name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        notes: notes.trim(),
      });

      Alert.alert(
        "Supplier Added",
        "Supplier saved successfully. It will sync automatically when internet is available.",
        [
          {
            text: "OK",
            onPress: () => router.back(),
          },
        ],
      );
    } catch (error) {
      console.error("Supplier creation failed:", error);

      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Unable to save supplier.",
      );
    } finally {
      setSaving(false);
    }
  };

  const openAddSupplier = useCallback(() => router.push("/suppliers/new"), []);

  const openAddModal = () => {
    resetForm();
    setModalVisible(true);
  };

  const isSearching = search.trim().length > 0;
  const pendingCount = useMemo(
    () => suppliers.filter((s) => s.sync_status !== "synced").length,
    [suppliers],
  );

  const renderItem = useCallback(
    ({ item }: { item: LocalSupplier }) => (
      <SupplierCard supplier={item} colors={colors} styles={styles} />
    ),
    [colors, styles],
  );

  const keyExtractor = useCallback(
    (item: LocalSupplier) => String(item.id),
    [],
  );

  const listHeader = (
    <View>
      <View style={[styles.summaryCard, { backgroundColor: colors.primary }]}>
        <View style={styles.summaryIcon}>
          <Truck size={22} color={colors.onPrimary} />
        </View>
        <View style={styles.flexShrink}>
          <Text style={styles.summaryLabel}>
            {isSearching ? "Matching suppliers" : "Total suppliers"}
          </Text>
          <Text style={styles.summaryValue}>{suppliers.length}</Text>
        </View>
        {pendingCount > 0 ? (
          <Text style={styles.summaryNote}>{pendingCount} to sync</Text>
        ) : null}
      </View>

      <View style={styles.listHeading}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {isSearching ? "Results" : "All suppliers"}
        </Text>
        <Text style={[styles.count, { color: colors.textSecondary }]}>
          {suppliers.length} {suppliers.length === 1 ? "supplier" : "suppliers"}
        </Text>
      </View>
    </View>
  );

  const listEmpty = (
    <View
      style={[
        styles.emptyContainer,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View
        style={[styles.emptyIcon, { backgroundColor: colors.iconBackground }]}
      >
        <Truck size={26} color={colors.primary} />
      </View>

      <Text style={[styles.emptyTitle, { color: colors.text }]}>
        {isSearching ? "No suppliers match your search" : "No suppliers yet"}
      </Text>

      <Text style={[styles.emptyDescription, { color: colors.textSecondary }]}>
        {isSearching
          ? "Try a different name, phone number or email."
          : "Add the suppliers you buy furniture from to keep their details in one place."}
      </Text>

      <Pressable
        onPress={isSearching ? () => setSearch("") : openAddSupplier}
        style={({ pressed }) => [
          styles.emptyButton,
          { backgroundColor: colors.primary },
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
      >
        {!isSearching && <Plus size={17} color={colors.onPrimary} />}
        <Text style={styles.emptyButtonText}>
          {isSearching ? "Clear search" : "Add supplier"}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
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

        <View style={styles.flexShrink}>
          <Text
            style={[styles.title, { color: colors.text }]}
            accessibilityRole="header"
          >
            Suppliers
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Manage your furniture suppliers
          </Text>
        </View>

        <Pressable
          onPress={openAddModal}
          accessibilityRole="button"
          accessibilityLabel="Add supplier"
          style={({ pressed }) => [
            styles.addButton,
            { backgroundColor: colors.primary },
            pressed && styles.pressed,
          ]}
        >
          <Plus size={18} color={colors.onPrimary} />
          <Text style={styles.addButtonText}>Add</Text>
        </Pressable>
      </View>

      <View
        style={[
          styles.searchContainer,
          {
            backgroundColor: colors.inputBackground,
            borderColor: colors.border,
          },
        ]}
      >
        <Search size={18} color={colors.textSecondary} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search name, phone or email"
          placeholderTextColor={colors.textSecondary}
          style={[styles.searchInput, { color: colors.text }]}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="never"
          accessibilityLabel="Search suppliers"
        />
        {search.length > 0 && (
          <Pressable
            onPress={() => setSearch("")}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <X size={18} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>

      <FlatList
        ref={listRef}
        data={suppliers}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.listContent}
        onScroll={(e) => setShowScrollTop(e.nativeEvent.contentOffset.y > 300)}
        scrollEventThrottle={32}
        initialNumToRender={8}
        windowSize={9}
        removeClippedSubviews={Platform.OS === "android"}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      />

      <ScrollToTopButton
        visible={showScrollTop}
        onPress={() =>
          listRef.current?.scrollToOffset({ offset: 0, animated: true })
        }
      />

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
                  Add Supplier
                </Text>

                <Text style={[styles.modalSubtitle, { color: mutedColor }]}>
                  Enter supplier information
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
                Supplier Name
              </Text>

              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Enter supplier name"
                autoCapitalize="words"
                returnKeyType="next"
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
                placeholder="supplier@example.com"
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

              <View
                style={[
                  styles.inputWithIcon,
                  styles.addressContainer,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor,
                  },
                ]}
              >
                <TextInput
                  value={address}
                  onChangeText={setAddress}
                  placeholder="Enter supplier address"
                  placeholderTextColor={mutedColor}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  style={[
                    styles.iconInput,
                    styles.addressInput,
                    { color: colors.text },
                  ]}
                />
              </View>

              <Text style={[styles.inputLabel, { color: colors.text }]}>
                Notes
              </Text>

              <View
                style={[
                  styles.inputWithIcon,
                  styles.notesContainer,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor,
                  },
                ]}
              >
                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="Additional supplier information..."
                  placeholderTextColor={mutedColor}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                  style={[
                    styles.iconInput,
                    styles.notesInput,
                    { color: colors.text },
                  ]}
                />
              </View>

              <Pressable
                onPress={handleSaveSupplier}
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
    </SafeAreaView>
  );
}

/* -------------------------------------------------------------------------- */
/*  Styles                                                                     */
/* -------------------------------------------------------------------------- */

const H_PAD = 18;

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    modalInput: {
      height: 48,
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 13,
      fontSize: 14,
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

    container: { flex: 1 },
    flexShrink: { flex: 1, minWidth: 0 },
    pressed: { opacity: 0.8, transform: [{ scale: 0.985 }] },

    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: H_PAD,
      marginTop: 8,
      marginBottom: 14,
    },
    backButton: {
      width: 44,
      height: 44,
      borderRadius: 12,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
    },
    title: { fontSize: 26, fontWeight: "700", letterSpacing: -0.4 },
    subtitle: { fontSize: 13, marginTop: 1 },
    addButton: {
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: 12,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    addButtonText: { color: colors.onPrimary, fontSize: 14, fontWeight: "600" },

    searchContainer: {
      height: 48,
      marginHorizontal: H_PAD,
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderRadius: 12,
      paddingHorizontal: 14,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    searchInput: {
      flex: 1,
      fontSize: 15,
      paddingVertical: Platform.OS === "android" ? 0 : 2,
    },

    listContent: {
      paddingHorizontal: H_PAD,
      paddingTop: 14,
      paddingBottom: 40,
      flexGrow: 1,
    },

    summaryCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      padding: 16,
      borderRadius: 16,
      marginBottom: 18,
      ...elevation,
    },
    summaryIcon: {
      width: 46,
      height: 46,
      borderRadius: 14,
      backgroundColor: "rgba(255,255,255,0.18)",
      alignItems: "center",
      justifyContent: "center",
    },
    summaryLabel: { color: colors.onHeader, fontSize: 13, fontWeight: "500" },
    summaryValue: {
      color: colors.onPrimary,
      fontSize: 28,
      fontWeight: "700",
      letterSpacing: -0.5,
      marginTop: 2,
      fontVariant: ["tabular-nums"],
    },
    summaryNote: { color: colors.onHeader, fontSize: 12, fontWeight: "600" },

    listHeading: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    sectionTitle: { fontSize: 17, fontWeight: "700", letterSpacing: -0.2 },
    count: { fontSize: 13 },

    card: {
      borderRadius: 14,
      padding: 14,
      borderWidth: StyleSheet.hairlineWidth * 2,
      marginBottom: 12,
      overflow: Platform.OS === "android" ? "hidden" : "visible",
      ...elevation,
    },
    cardTop: { flexDirection: "row", alignItems: "center", gap: 12 },
    avatar: {
      width: 46,
      height: 46,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarText: { fontSize: 19, fontWeight: "700" },
    name: { fontSize: 16, fontWeight: "600", letterSpacing: -0.1 },
    syncRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginTop: 4,
    },
    syncDot: { width: 7, height: 7, borderRadius: 4 },
    caption: { fontSize: 12 },

    contacts: {
      borderTopWidth: StyleSheet.hairlineWidth * 2,
      marginTop: 12,
      paddingTop: 12,
      gap: 9,
    },
    contactRow: { flexDirection: "row", alignItems: "center", gap: 9 },
    contactText: { fontSize: 13, flex: 1 },

    emptyContainer: {
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderRadius: 14,
      paddingVertical: 32,
      paddingHorizontal: 24,
      alignItems: "center",
    },
    emptyIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyTitle: { fontSize: 16, fontWeight: "700", marginTop: 14 },
    emptyDescription: {
      fontSize: 13,
      textAlign: "center",
      lineHeight: 19,
      marginTop: 6,
      maxWidth: 280,
    },
    emptyButton: {
      marginTop: 18,
      minHeight: 44,
      paddingHorizontal: 22,
      borderRadius: 10,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
    },
    emptyButtonText: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: "600",
    },

    keyboardContainer: {
      flex: 1,
    },
    scrollContent: {
      padding: 18,
      paddingBottom: 30,
    },
    headerText: {
      marginLeft: 13,
      flex: 1,
    },
    heading: {
      fontSize: 24,
      fontWeight: "700",
    },
    introCard: {
      flexDirection: "row",
      alignItems: "center",
      borderWidth: 1,
      borderRadius: 10,
      padding: 15,
      marginBottom: 18,
    },
    introIcon: {
      width: 50,
      height: 50,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    introText: {
      flex: 1,
      marginLeft: 13,
    },
    introTitle: {
      fontSize: 15,
      fontWeight: "700",
    },
    introDescription: {
      fontSize: 12,
      lineHeight: 18,
      marginTop: 4,
    },
    formCard: {
      borderWidth: 1,
      borderRadius: 10,
      padding: 16,
    },
    inputLabel: {
      fontSize: 13,
      fontWeight: "600",
      marginTop: 17,
      marginBottom: 8,
    },
    input: {
      height: 49,
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 13,
      fontSize: 14,
    },
    inputWithIcon: {
      minHeight: 49,
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 13,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    iconInput: {
      flex: 1,
      height: 49,
      fontSize: 14,
      paddingVertical: 0,
    },
    addressContainer: {
      alignItems: "flex-start",
      paddingTop: 10,
    },
    addressInput: {
      height: 75,
      paddingTop: 0,
    },
    notesContainer: {
      alignItems: "flex-start",
      paddingTop: 10,
    },
    notesInput: {
      height: 95,
      paddingTop: 0,
    },
    offlineNotice: {
      flexDirection: "row",
      alignItems: "center",
      padding: 13,
      borderRadius: 8,
      marginTop: 17,
      gap: 10,
    },
    offlineDot: {
      width: 9,
      height: 9,
      borderRadius: 5,
      backgroundColor: colors.successSolid,
    },
    offlineText: {
      flex: 1,
      fontSize: 11,
      lineHeight: 17,
    },
    saveButton: {
      height: 52,
      borderRadius: 8,
      marginTop: 20,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 9,
    },
    saveButtonText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: "700",
    },
  });
}
