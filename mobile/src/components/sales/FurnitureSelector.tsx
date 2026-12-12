import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Check, Plus, Search, X, Armchair } from "lucide-react-native";
import type { NewSaleInventoryItem } from "@/services/new-sale-local";
import { useTheme } from "@/theme/ThemeContext";
import { ScrollView } from "react-native";

type Props = {
  inventory: NewSaleInventoryItem[];
  selectedItemIds: string[];
  loading: boolean;
  onAddItems: (items: NewSaleInventoryItem[]) => void;
};

export default function FurnitureSelector({
  inventory,
  selectedItemIds,
  loading,
  onAddItems,
}: Props) {
  const [quantity, setQuantity] = useState("1");
  const [selectionError, setSelectionError] = useState("");
  const [search, setSearch] = useState("");
  const [isFocused, setIsFocused] = useState(false);

  const { colors } = useTheme();
  const styles = createStyles(colors);

  const filteredInventory = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];

    return inventory.filter((item) => {
      const searchableText = [
        item.product_name,
        item.model_number,
        item.brand,
        item.material,
        item.color,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchableText.includes(query);
    });
  }, [inventory, search]);

  function handleAddItem(item: NewSaleInventoryItem) {
    const requestedQuantity = Number(quantity);

    if (!Number.isInteger(requestedQuantity) || requestedQuantity < 1) {
      setSelectionError("Enter a quantity of at least 1.");
      return;
    }

    // Find all unselected available units of this same product.
    // The searched model is prioritised, followed by other model numbers.
    const availableUnits = inventory
      .filter(
        (unit) =>
          unit.product_id === item.product_id &&
          !selectedItemIds.includes(unit.id),
      )
      .sort((a, b) => {
        if (a.id === item.id) return -1;
        if (b.id === item.id) return 1;

        return a.model_number.localeCompare(b.model_number, undefined, {
          numeric: true,
        });
      });

    if (availableUnits.length < requestedQuantity) {
      setSelectionError(
        `Only ${availableUnits.length} unselected unit(s) of ${item.product_name} are available.`,
      );
      return;
    }

    onAddItems(availableUnits.slice(0, requestedQuantity));

    setQuantity("1");
    setSelectionError("");
    setSearch("");
    setIsFocused(false);
  }

  const showResults = isFocused && search.trim().length > 0;

  return (
    <View style={styles.section}>
      {/* Heading */}
      <View style={styles.headingRow}>
        <View style={styles.iconBox}>
          <Armchair size={19} color={colors.primary} />
        </View>

        <View style={styles.headingText}>
          <Text style={styles.sectionTitle}>Select product</Text>
          <Text style={styles.sectionSubtitle}>
            Search by product name or scan a model number
          </Text>
        </View>

        <View style={styles.countBadge}>
          <Text style={styles.countText}>{inventory.length}</Text>
        </View>
      </View>

      {/* Search */}
      <View style={styles.searchBox}>
        <Search size={18} color={colors.textSecondary} />

        <TextInput
          style={styles.searchInput}
          placeholder="Product, model, brand..."
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setSelectionError("");
          }}
          placeholderTextColor={colors.textSecondary}
          autoCapitalize="none"
          autoCorrect={false}
          onFocus={() => setIsFocused(true)}
          returnKeyType="search"
        />

        {!!search && (
          <Pressable
            onPress={() => {
              setSearch("");
              setSelectionError("");
              setIsFocused(false);
            }}
            hitSlop={10}
          >
            <X size={18} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>

      {/* Quantity */}
      <View style={styles.quantityRow}>
        <View style={styles.quantityInfo}>
          <Text style={styles.quantityLabel}>Quantity to add</Text>
          <Text style={styles.quantityHint}>
            Select multiple units of the same product
          </Text>
        </View>

        <TextInput
          style={styles.quantityInput}
          value={quantity}
          onChangeText={(value) => {
            setQuantity(value.replace(/[^0-9]/g, ""));
            setSelectionError("");
          }}
          keyboardType="number-pad"
          placeholder="1"
          placeholderTextColor={colors.textSecondary}
          selectTextOnFocus
        />
      </View>

      {/* Selection error */}
      {!!selectionError && (
        <View style={styles.errorBox}>
          <Text style={styles.selectionError}>{selectionError}</Text>
        </View>
      )}

      {/* Loading */}
      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator color={colors.primary} size="large" />
          <Text style={styles.loadingText}>Loading available product...</Text>
        </View>
      ) : showResults ? (
        <View style={styles.resultsBox}>
          <Text style={styles.resultCount}>
            {filteredInventory.length} matching inventory item(s)
          </Text>

          {filteredInventory.length === 0 ? (
            <View style={styles.emptyState}>
              <Search size={22} color={colors.textSecondary} />

              <Text style={styles.emptyTitle}>No matching product</Text>

              <Text style={styles.emptyText}>
                Check the product name or model number and try again.
              </Text>
            </View>
          ) : (
            <ScrollView
              style={styles.inventoryList}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
            >
              {filteredInventory.slice(0, 40).map((item) => {
                const added = selectedItemIds.includes(item.id);

                const availableForProduct = inventory.filter(
                  (unit) =>
                    unit.product_id === item.product_id &&
                    !selectedItemIds.includes(unit.id),
                ).length;

                return (
                  <View key={item.id} style={styles.inventoryCard}>
                    <View style={styles.inventoryInfo}>
                      <Text style={styles.productName}>
                        {item.product_name}
                      </Text>

                      <Text style={styles.modelNumber}>
                        Model: {item.model_number}
                      </Text>

                      {!![item.brand, item.material, item.color].filter(Boolean)
                        .length && (
                        <Text style={styles.productDetails}>
                          {[item.brand, item.material, item.color]
                            .filter(Boolean)
                            .join(" • ")}
                        </Text>
                      )}

                      <Text style={styles.stockText}>
                        {added
                          ? "This unit is already in the sale"
                          : `${availableForProduct} unit(s) available for this product`}
                      </Text>
                    </View>

                    <Pressable
                      style={[styles.addButton, added && styles.addedButton]}
                      disabled={added || availableForProduct === 0}
                      onPress={() => handleAddItem(item)}
                    >
                      {added ? (
                        <Check size={16} color={colors.success} />
                      ) : (
                        <Plus size={16} color={colors.onPrimary} />
                      )}

                      <Text
                        style={[
                          styles.addButtonText,
                          added && styles.addedButtonText,
                        ]}
                      >
                        {added ? "Added" : `Add ${quantity || "1"}`}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      ) : (
        <Text style={styles.searchHint}>
          {inventory.length === 0
            ? "No available product in stock."
            : "Enter a product name or model number to see matching items."}
        </Text>
      )}
    </View>
  );
}

function createStyles(colors: any) {
  return StyleSheet.create({
    inventoryList: {
      maxHeight: 350,
    },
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
      marginBottom: 15,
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
      flex: 1,
      marginLeft: 11,
    },

    sectionTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colors.text,
    },

    sectionSubtitle: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 3,
    },

    countBadge: {
      minWidth: 30,
      height: 28,
      paddingHorizontal: 8,
      borderRadius: 8,
      backgroundColor: colors.surfaceSecondary,
      alignItems: "center",
      justifyContent: "center",
    },

    countText: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.textSecondary,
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

    quantityRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 15,
    },

    quantityInfo: {
      flex: 1,
      paddingRight: 10,
    },

    quantityLabel: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
    },

    quantityHint: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 3,
    },

    quantityInput: {
      width: 76,
      height: 42,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 10,
      color: colors.text,
      textAlign: "center",
      fontSize: 15,
      fontWeight: "600",
      backgroundColor: colors.inputBackground,
    },

    searchHint: {
      fontSize: 12,
      lineHeight: 18,
      color: colors.textSecondary,
      marginTop: 12,
    },

    resultsBox: {
      marginTop: 12,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 11,
      maxHeight: 340,
    },

    resultCount: {
      fontSize: 11,
      fontWeight: "600",
      color: colors.textSecondary,
      paddingVertical: 11,
    },

    inventoryCard: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: 10,
    },

    inventoryInfo: {
      flex: 1,
    },

    productName: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
    },

    modelNumber: {
      fontSize: 12,
      color: colors.primary,
      fontWeight: "600",
      marginTop: 4,
    },

    productDetails: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 3,
    },

    stockText: {
      fontSize: 10,
      color: colors.success,
      marginTop: 5,
    },

    addButton: {
      minHeight: 36,
      backgroundColor: colors.primary,
      borderRadius: 8,
      paddingHorizontal: 10,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
    },

    addButtonText: {
      color: colors.onPrimary,
      fontSize: 11,
      fontWeight: "600",
    },

    addedButton: {
      backgroundColor: colors.surfaceSecondary,
    },

    addedButtonText: {
      color: colors.success,
    },

    emptyState: {
      alignItems: "center",
      paddingVertical: 24,
      paddingHorizontal: 12,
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

    helperText: {
      fontSize: 11,
      color: colors.textSecondary,
      paddingVertical: 10,
      lineHeight: 17,
    },

    errorBox: {
      backgroundColor: colors.surfaceSecondary,
      borderRadius: 8,
      padding: 10,
      marginTop: 10,
      borderWidth: 1,
      borderColor: colors.danger,
    },

    selectionError: {
      color: colors.danger,
      fontSize: 12,
      lineHeight: 17,
    },

    loadingBox: {
      alignItems: "center",
      paddingVertical: 22,
    },

    loadingText: {
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 9,
    },
  });
}
