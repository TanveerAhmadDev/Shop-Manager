import { useMemo, useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Truck,
  X,
} from "lucide-react-native";

import {
  getLocalSuppliers,
  type LocalSupplier,
  getShop,
} from "@/database/database";

import { useTheme, type ThemeColors } from "@/theme/ThemeContext";

export default function SuppliersScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [suppliers, setSuppliers] = useState<LocalSupplier[]>([]);
  const [search, setSearch] = useState("");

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
      Alert.alert("Error", "Unable to load suppliers.");
    }
  }, [search]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const openAddSupplier = () => {
    router.push("/suppliers/new");
  };

  const openSupplierDetails = (supplier: LocalSupplier) => {
    router.push({
      pathname: "/suppliers/[id]",
      params: { id: supplier.id },
    });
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
          <View style={styles.headerText}>
            <Text style={[styles.heading, { color: colors.text }]}>
              Suppliers
            </Text>

            <Text style={[styles.subtitle, { color: mutedColor }]}>
              Manage your furniture suppliers
            </Text>
          </View>

          <Pressable
            onPress={openAddSupplier}
            style={[styles.addButton, { backgroundColor: colors.primary }]}
          >
            <Plus size={20} color={colors.onPrimary} />
            <Text style={styles.addButtonText}>Add</Text>
          </Pressable>
        </View>

        {/* Summary */}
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
            <Truck size={22} color={colors.primary} />
          </View>

          <View style={styles.summaryInfo}>
            <Text style={[styles.summaryLabel, { color: mutedColor }]}>
              Total Suppliers
            </Text>

            <Text style={[styles.summaryValue, { color: colors.text }]}>
              {suppliers.length}
            </Text>
          </View>
        </View>

        {/* Search */}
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
            <Pressable onPress={() => setSearch("")}>
              <X size={19} color={mutedColor} />
            </Pressable>
          )}
        </View>

        {/* List heading */}
        <View style={styles.listHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            All Suppliers
          </Text>

          <Text style={[styles.supplierCount, { color: mutedColor }]}>
            {suppliers.length} found
          </Text>
        </View>

        {/* Supplier list */}
        {suppliers.length === 0 ? (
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
              <Truck size={30} color={colors.primary} />
            </View>

            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {search ? "No suppliers found" : "No suppliers yet"}
            </Text>

            <Text style={[styles.emptyDescription, { color: mutedColor }]}>
              {search
                ? "Try searching with another name or phone number."
                : "Add your furniture suppliers to keep their information organized."}
            </Text>

            {!search && (
              <Pressable
                onPress={openAddSupplier}
                style={[
                  styles.emptyButton,
                  { backgroundColor: colors.primary },
                ]}
              >
                <Plus size={18} color={colors.onPrimary} />
                <Text style={styles.emptyButtonText}>Add Supplier</Text>
              </Pressable>
            )}
          </View>
        ) : (
          suppliers.map((supplier) => (
            <Pressable
              key={supplier.id}
              onPress={() => openSupplierDetails(supplier)}
              style={[
                styles.supplierCard,
                {
                  backgroundColor: surfaceColor,
                  borderColor,
                },
              ]}
            >
              {/* Supplier information */}
              <View style={styles.supplierTop}>
                <View
                  style={[
                    styles.avatar,
                    { backgroundColor: colors.iconBackground },
                  ]}
                >
                  <Text style={[styles.avatarText, { color: colors.primary }]}>
                    {supplier.supplier_name.trim().charAt(0).toUpperCase()}
                  </Text>
                </View>

                <View style={styles.supplierInfo}>
                  <Text
                    style={[styles.supplierName, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {supplier.supplier_name}
                  </Text>

                  <Text
                    style={[styles.supplierSubtitle, { color: mutedColor }]}
                  >
                    Furniture Supplier
                  </Text>
                </View>
              </View>

              {/* Contact details */}
              {(supplier.phone || supplier.email || supplier.address) && (
                <View
                  style={[
                    styles.contactSection,
                    { borderTopColor: borderColor },
                  ]}
                >
                  {supplier.phone && (
                    <View style={styles.contactRow}>
                      <Phone size={15} color={mutedColor} />

                      <Text
                        style={[
                          styles.contactText,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {supplier.phone}
                      </Text>
                    </View>
                  )}

                  {supplier.email && (
                    <View style={styles.contactRow}>
                      <Mail size={15} color={mutedColor} />

                      <Text
                        style={[
                          styles.contactText,
                          { color: colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {supplier.email}
                      </Text>
                    </View>
                  )}

                  {supplier.address && (
                    <View style={styles.contactRow}>
                      <MapPin size={15} color={mutedColor} />

                      <Text
                        style={[
                          styles.contactText,
                          { color: colors.textSecondary },
                        ]}
                        numberOfLines={2}
                      >
                        {supplier.address}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {/* Sync status */}
              <View style={styles.cardFooter}>
                <View
                  style={[
                    styles.syncDot,
                    {
                      backgroundColor:
                        supplier.sync_status === "synced"
                          ? colors.successSolid
                          : "#D97706",
                    },
                  ]}
                />

                <Text style={[styles.syncText, { color: mutedColor }]}>
                  {supplier.sync_status === "synced"
                    ? "Synced"
                    : "Pending sync"}
                </Text>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 35,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 22,
  },
  headerText: {
    flex: 1,
  },
  heading: {
    fontSize: 25,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 13,
    marginTop: 5,
  },
  addButton: {
    height: 43,
    paddingHorizontal: 15,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginLeft: 10,
  },
  addButtonText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 15,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 20,
  },
  summaryIcon: {
    width: 45,
    height: 45,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryInfo: {
    marginLeft: 13,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: "500",
  },
  summaryValue: {
    fontSize: 22,
    fontWeight: "700",
    marginTop: 3,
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
  supplierCount: {
    fontSize: 12,
  },
  supplierCard: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 15,
    marginBottom: 12,
  },
  supplierTop: {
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
  supplierInfo: {
    flex: 1,
    marginLeft: 11,
  },
  supplierName: {
    fontSize: 15,
    fontWeight: "600",
  },
  supplierSubtitle: {
    fontSize: 11,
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
});
