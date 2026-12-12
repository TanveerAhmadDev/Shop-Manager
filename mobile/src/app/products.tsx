import { useFocusEffect, useRouter } from "expo-router";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Package,
  Pencil,
  Plus,
  Search,
  X,
} from "lucide-react-native";
import { useMemo, useCallback, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  createProduct,
  deactivateProduct,
  getCategories,
  getProducts,
  updateProduct,
  type Category,
  type Product,
} from "@/database/product-database";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";

export default function ProductsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const router = useRouter();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showInactive, setShowInactive] = useState(false);

  const [productName, setProductName] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [brand, setBrand] = useState("");
  const [material, setMaterial] = useState("");
  const [color, setColor] = useState("");

  const loadData = useCallback(() => {
    try {
      setProducts(getProducts());
      setCategories(getCategories());
    } catch (error) {
      console.error("Failed to load products:", error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const resetForm = () => {
    setProductName("");
    setCategoryId(null);
    setDescription("");
    setBrand("");
    setMaterial("");
    setColor("");
    setEditingId(null);
    setShowCategories(false);
    setShowForm(false);
  };

  const selectedCategory = categories.find(
    (category) => category.id === categoryId,
  );

  const filteredProducts = products.filter((product) => {
    const term = search.trim().toLowerCase();

    const matchesSearch =
      !term ||
      product.product_name.toLowerCase().includes(term) ||
      (product.brand || "").toLowerCase().includes(term) ||
      (product.material || "").toLowerCase().includes(term) ||
      (product.color || "").toLowerCase().includes(term);

    const matchesStatus = showInactive
      ? product.is_active === 0
      : product.is_active === 1;

    return matchesSearch && matchesStatus;
  });

  const activeCount = products.filter(
    (product) => product.is_active === 1,
  ).length;

  const inactiveCount = products.filter(
    (product) => product.is_active === 0,
  ).length;

  const getCategoryName = (id: string | null) => {
    return (
      categories.find((category) => category.id === id)?.name || "Uncategorized"
    );
  };

  const handleSave = () => {
    if (!productName.trim()) {
      Alert.alert("Required", "Please enter a product name.");
      return;
    }

    try {
      const productData = {
        product_name: productName,
        category_id: categoryId,
        description,
        brand,
        material,
        color,
      };

      if (editingId) {
        updateProduct(editingId, productData);
      } else {
        createProduct(productData);
      }

      loadData();
      resetForm();

      Alert.alert("Success", editingId ? "Product updated." : "Product added.");
    } catch (error) {
      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Something went wrong.",
      );
    }
  };

  const handleEdit = (product: Product) => {
    setEditingId(product.id);
    setProductName(product.product_name);
    setCategoryId(product.category_id);
    setDescription(product.description || "");
    setBrand(product.brand || "");
    setMaterial(product.material || "");
    setColor(product.color || "");
    setShowCategories(false);
    setShowForm(true);
  };

  const handleDeactivate = (product: Product) => {
    Alert.alert(
      "Deactivate Product",
      `Are you sure you want to deactivate ${product.product_name}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Deactivate",
          style: "destructive",
          onPress: () => {
            try {
              deactivateProduct(product.id);
              loadData();
            } catch (error) {
              Alert.alert(
                "Error",
                error instanceof Error
                  ? error.message
                  : "Could not deactivate product.",
              );
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      {!showForm ? (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View>
              {/* Header */}
              <View style={styles.header}>
                <View style={styles.headerTop}>
                  <Pressable
                    onPress={() => router.back()}
                    style={styles.backButton}
                  >
                    <ArrowLeft size={20} color={colors.onPrimary} />
                  </Pressable>

                  <Pressable
                    style={styles.addButton}
                    onPress={() => setShowForm(true)}
                  >
                    <Plus size={18} color={colors.onPrimary} />
                    <Text style={styles.addButtonText}>Add Product</Text>
                  </Pressable>
                </View>

                <Text style={styles.eyebrow}>INVENTORY MANAGEMENT</Text>
                <Text style={styles.headerTitle}>Products</Text>
                <Text style={styles.headerSubtitle}>
                  Manage your furniture catalogue and product details.
                </Text>

                <View style={styles.headerStats}>
                  <View style={styles.headerStat}>
                    <Package size={16} color={colors.textTertiary} />
                    <Text style={styles.headerStatText}>
                      {products.length} total products
                    </Text>
                  </View>
                </View>
              </View>

              {/* Product statistics */}
              <View style={styles.statsRow}>
                <Pressable
                  style={[
                    styles.statItem,
                    !showInactive && styles.selectedStat,
                  ]}
                  onPress={() => setShowInactive(false)}
                >
                  <Text style={styles.statLabel}>Active</Text>
                  <Text style={styles.statValue}>{activeCount}</Text>
                  <View style={styles.statBottom}>
                    <View style={styles.activeDot} />
                    <Text style={styles.statHint}>Available</Text>
                  </View>
                </Pressable>

                <Pressable
                  style={[styles.statItem, showInactive && styles.selectedStat]}
                  onPress={() => setShowInactive(true)}
                >
                  <Text style={styles.statLabel}>Inactive</Text>
                  <Text style={styles.statValue}>{inactiveCount}</Text>
                  <View style={styles.statBottom}>
                    <View style={styles.inactiveDot} />
                    <Text style={styles.statHint}>Deactivated</Text>
                  </View>
                </Pressable>
              </View>

              {/* Search */}
              <View style={styles.searchContainer}>
                <Search size={19} color={colors.textTertiary} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search name, brand, material..."
                  placeholderTextColor={colors.textTertiary}
                  value={search}
                  onChangeText={setSearch}
                />

                {search.length > 0 && (
                  <Pressable onPress={() => setSearch("")}>
                    <X size={18} color={colors.textTertiary} />
                  </Pressable>
                )}
              </View>

              {/* List heading */}
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={styles.sectionTitle}>
                    {showInactive ? "Inactive Products" : "Product Catalogue"}
                  </Text>
                  <Text style={styles.sectionSubtitle}>
                    {showInactive
                      ? "Previously deactivated products"
                      : "Your furniture products"}
                  </Text>
                </View>

                <Text style={styles.resultCount}>
                  {filteredProducts.length} items
                </Text>
              </View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIcon}>
                <Package size={30} color={colors.primary} />
              </View>

              <Text style={styles.emptyTitle}>No products found</Text>
              <Text style={styles.emptyText}>
                {search
                  ? "Try searching with another keyword."
                  : showInactive
                    ? "You have no inactive products."
                    : "Start building your furniture catalogue."}
              </Text>

              {!showInactive && (
                <Pressable
                  style={styles.emptyButton}
                  onPress={() => setShowForm(true)}
                >
                  <Plus size={17} color={colors.onPrimary} />
                  <Text style={styles.emptyButtonText}>Add first product</Text>
                </Pressable>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.productRow}>
              <View style={styles.productIcon}>
                <Package size={21} color={colors.primary} />
              </View>

              <View style={styles.productInfo}>
                <Text style={styles.productName}>{item.product_name}</Text>

                <Text style={styles.productCategory}>
                  {getCategoryName(item.category_id)}
                </Text>

                <Text style={styles.productDetails} numberOfLines={1}>
                  {[item.brand, item.material, item.color]
                    .filter(Boolean)
                    .join(" · ") || "No additional details"}
                </Text>
              </View>

              <View style={styles.productActions}>
                <Pressable
                  style={styles.editButton}
                  onPress={() => handleEdit(item)}
                >
                  <Pencil size={17} color={colors.primary} />
                </Pressable>

                {!showInactive && (
                  <Pressable
                    style={styles.deactivateButton}
                    onPress={() => handleDeactivate(item)}
                  >
                    <X size={17} color={colors.danger} />
                  </Pressable>
                )}
              </View>
            </View>
          )}
        />
      ) : (
        <View style={styles.formScreen}>
          {/* Form header */}
          <View style={styles.formHeader}>
            <Pressable onPress={resetForm} style={styles.formBackButton}>
              <ArrowLeft size={20} color={colors.text} />
            </Pressable>

            <View style={styles.formHeaderText}>
              <Text style={styles.formHeaderTitle}>
                {editingId ? "Edit Product" : "New Product"}
              </Text>
              <Text style={styles.formHeaderSubtitle}>
                Enter your furniture product details
              </Text>
            </View>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.formScroll}
          >
            <View style={styles.formIntro}>
              <View style={styles.formIntroIcon}>
                <Package size={25} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.formIntroTitle}>Product information</Text>
                <Text style={styles.formIntroText}>
                  Fields marked with * are required.
                </Text>
              </View>
            </View>

            <Text style={styles.label}>Product Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Single Bed"
              placeholderTextColor={colors.textTertiary}
              value={productName}
              onChangeText={setProductName}
            />

            <Text style={styles.label}>Category</Text>
            <Pressable
              style={styles.categorySelector}
              onPress={() => setShowCategories(!showCategories)}
            >
              <Text
                style={[
                  styles.categorySelectorText,
                  !selectedCategory && styles.placeholderText,
                ]}
              >
                {selectedCategory?.name || "Select Category"}
              </Text>
              <ChevronDown size={19} color={colors.textSecondary} />
            </Pressable>

            {showCategories && (
              <View style={styles.categoryList}>
                {categories.length === 0 ? (
                  <Text style={styles.noCategoryText}>
                    No categories available. Create a category first.
                  </Text>
                ) : (
                  categories.map((category) => (
                    <Pressable
                      key={category.id}
                      style={styles.categoryOption}
                      onPress={() => {
                        setCategoryId(category.id);
                        setShowCategories(false);
                      }}
                    >
                      <Text style={styles.categoryOptionText}>
                        {category.name}
                      </Text>
                      {categoryId === category.id && (
                        <Check size={18} color={colors.primary} />
                      )}
                    </Pressable>
                  ))
                )}

                <Pressable
                  style={styles.categoryOption}
                  onPress={() => {
                    setCategoryId(null);
                    setShowCategories(false);
                  }}
                >
                  <Text style={styles.categoryOptionText}>Uncategorized</Text>
                  {categoryId === null && <Check size={18} color={colors.primary} />}
                </Pressable>
              </View>
            )}

            <Text style={styles.label}>Brand</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Local Brand"
              placeholderTextColor={colors.textTertiary}
              value={brand}
              onChangeText={setBrand}
            />

            <Text style={styles.label}>Material</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Wood"
              placeholderTextColor={colors.textTertiary}
              value={material}
              onChangeText={setMaterial}
            />

            <Text style={styles.label}>Color</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. White"
              placeholderTextColor={colors.textTertiary}
              value={color}
              onChangeText={setColor}
            />

            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, styles.descriptionInput]}
              placeholder="Optional product description"
              placeholderTextColor={colors.textTertiary}
              value={description}
              onChangeText={setDescription}
              multiline
            />

            <View style={styles.formActions}>
              <Pressable style={styles.cancelButton} onPress={resetForm}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>

              <Pressable style={styles.saveButton} onPress={handleSave}>
                <Check size={18} color={colors.onPrimary} />
                <Text style={styles.saveText}>
                  {editingId ? "Update Product" : "Save Product"}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      )}
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  listContent: {
    paddingBottom: 35,
    flexGrow: 1,
  },

  header: {
    backgroundColor: colors.headerBackground,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 24,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 27,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: colors.primary,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 8,
  },
  addButtonText: {
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: "600",
  },
  eyebrow: {
    color: colors.textTertiary,
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 1.5,
  },
  headerTitle: {
    color: colors.onPrimary,
    fontSize: 29,
    fontWeight: "700",
    marginTop: 7,
  },
  headerSubtitle: {
    color: colors.onHeader,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 5,
  },
  headerStats: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 21,
  },
  headerStat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerStatText: {
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: "600",
  },

  statsRow: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginTop: 22,
    gap: 12,
  },
  statItem: {
    flex: 1,
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  selectedStat: {
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceSecondary,
  },
  statLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  statValue: {
    color: colors.text,
    fontSize: 25,
    fontWeight: "700",
    marginTop: 7,
  },
  statBottom: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 7,
  },
  activeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.successSolid,
  },
  inactiveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.dangerSolid,
  },
  statHint: {
    color: colors.textTertiary,
    fontSize: 10,
  },

  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    marginHorizontal: 20,
    marginTop: 22,
    paddingHorizontal: 15,
    height: 49,
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    color: colors.text,
    fontSize: 13,
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 22,
    marginTop: 26,
    marginBottom: 12,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
  },
  sectionSubtitle: {
    color: colors.textTertiary,
    fontSize: 11,
    marginTop: 4,
  },
  resultCount: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "600",
  },
  productRow: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  productIcon: {
    width: 45,
    height: 45,
    borderRadius: 10,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 13,
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  productCategory: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "600",
    marginTop: 4,
  },
  productDetails: {
    color: colors.textTertiary,
    fontSize: 11,
    marginTop: 5,
  },
  productActions: {
    flexDirection: "row",
    alignItems: "center",
    marginLeft: 5,
  },
  editButton: {
    padding: 9,
  },
  deactivateButton: {
    padding: 9,
  },

  emptyContainer: {
    alignItems: "center",
    paddingHorizontal: 25,
    paddingTop: 55,
  },
  emptyIcon: {
    width: 65,
    height: 65,
    borderRadius: 22,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
    marginTop: 15,
  },
  emptyText: {
    color: colors.textTertiary,
    fontSize: 12,
    marginTop: 6,
    textAlign: "center",
  },
  emptyButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 19,
  },
  emptyButtonText: {
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: "600",
  },

  formScreen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  formHeader: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    paddingHorizontal: 18,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  formBackButton: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  formHeaderText: {
    flex: 1,
  },
  formHeaderTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  formHeaderSubtitle: {
    color: colors.textTertiary,
    fontSize: 11,
    marginTop: 3,
  },
  formScroll: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 35,
  },
  formIntro: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  formIntroIcon: {
    width: 47,
    height: 47,
    borderRadius: 10,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  formIntroTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  formIntroText: {
    color: colors.textTertiary,
    fontSize: 11,
    marginTop: 4,
  },
  label: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 17,
    marginBottom: 8,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 14,
    color: colors.text,
  },
  descriptionInput: {
    minHeight: 95,
    textAlignVertical: "top",
  },
  categorySelector: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  categorySelectorText: {
    color: colors.text,
    fontSize: 14,
  },
  placeholderText: {
    color: colors.textTertiary,
  },
  categoryList: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    marginTop: 6,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  categoryOption: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  categoryOptionText: {
    color: colors.text,
    fontSize: 13,
  },
  noCategoryText: {
    color: colors.textTertiary,
    fontSize: 12,
    padding: 14,
  },
  formActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 25,
  },
  cancelButton: {
    paddingHorizontal: 17,
    paddingVertical: 13,
    borderRadius: 8,
    backgroundColor: colors.surfaceSecondary,
  },
  cancelText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  saveText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: "600",
  },
});
