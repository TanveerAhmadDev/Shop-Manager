import { useFocusEffect, useRouter } from "expo-router";
import {
  ArrowLeft,
  Check,
  FolderOpen,
  Layers,
  Pencil,
  Plus,
  Tag,
  X,
} from "lucide-react-native";
import { useMemo, useCallback, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  createCategory,
  getCategories,
  updateCategory,
  type Category,
} from "@/database/product-database";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";


export default function CategoriesScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const router = useRouter();

  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const loadCategories = () => {
    setCategories(getCategories());
  };

  useFocusEffect(
    useCallback(() => {
      loadCategories();
    }, []),
  );

  function resetForm() {
    setName("");
    setDescription("");
    setEditingId(null);
    setShowForm(false);
  }

  function handleSave() {
    if (!name.trim()) {
      Alert.alert("Required", "Please enter a category name.");
      return;
    }

    try {
      if (editingId) {
        updateCategory(editingId, name, description);
      } else {
        createCategory(name, description);
      }

      loadCategories();
      resetForm();

      Alert.alert(
        "Success",
        editingId ? "Category updated." : "Category added.",
      );
    } catch (error) {
      Alert.alert(
        "Error",
        error instanceof Error
          ? error.message.includes("UNIQUE constraint")
            ? "This category already exists."
            : error.message
          : "Something went wrong.",
      );
    }
  }

  function handleEdit(category: Category) {
    setName(category.name);
    setDescription(category.description || "");
    setEditingId(category.id);
    setShowForm(true);
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      {showForm ? (
        <>
          <View style={styles.formHeader}>
            <Pressable onPress={resetForm} style={styles.headerIcon}>
              <ArrowLeft size={21} color={colors.onPrimary} />
            </Pressable>

            <View style={styles.headerText}>
              <Text style={styles.headerTitle}>
                {editingId ? "Edit Category" : "New Category"}
              </Text>
              <Text style={styles.headerSubtitle}>
                Organize your furniture products
              </Text>
            </View>
          </View>

          <View style={styles.formContent}>
            <View style={styles.formIntro}>
              <View style={styles.formIcon}>
                <Tag size={28} color={colors.primary} />
              </View>
              <Text style={styles.formIntroTitle}>Category Information</Text>
              <Text style={styles.formIntroText}>
                Add a name and optional description for this category.
              </Text>
            </View>

            <View style={styles.form}>
              <Text style={styles.label}>Category Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Bedroom Furniture"
                placeholderTextColor={colors.textTertiary}
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />

              <Text style={styles.label}>Description</Text>
              <TextInput
                style={[styles.input, styles.descriptionInput]}
                placeholder="Describe this category (optional)"
                placeholderTextColor={colors.textTertiary}
                value={description}
                onChangeText={setDescription}
                multiline
                textAlignVertical="top"
              />

              <View style={styles.formActions}>
                <Pressable style={styles.cancelButton} onPress={resetForm}>
                  <X size={18} color={colors.textSecondary} />
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>

                <Pressable style={styles.saveButton} onPress={handleSave}>
                  <Check size={18} color={colors.onPrimary} />
                  <Text style={styles.saveText}>
                    {editingId ? "Update Category" : "Save Category"}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </>
      ) : (
        <>
          <View style={styles.header}>
            <View style={styles.headerTop}>
              <Pressable
                onPress={() => router.back()}
                style={styles.headerIcon}
              >
                <ArrowLeft size={21} color={colors.onPrimary} />
              </Pressable>

              <View style={styles.headerText}>
                <Text style={styles.headerTitle}>Categories</Text>
                <Text style={styles.headerSubtitle}>
                  Manage your furniture collection
                </Text>
              </View>

              <View style={styles.headerTag}>
                <Layers size={21} color={colors.onPrimary} />
              </View>
            </View>

            <View style={styles.statsContainer}>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{categories.length}</Text>
                <Text style={styles.statLabel}>Total Categories</Text>
              </View>

              <View style={styles.statDivider} />

              <View style={styles.statItem}>
                <Text style={styles.statValue}>
                  {categories.filter((item) => item.description?.trim()).length}
                </Text>
                <Text style={styles.statLabel}>With Description</Text>
              </View>
            </View>
          </View>

          <View style={styles.content}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Your Categories</Text>
                <Text style={styles.sectionSubtitle}>
                  {categories.length} categories available
                </Text>
              </View>

              <Pressable
                style={styles.addButton}
                onPress={() => setShowForm(true)}
              >
                <Plus size={19} color={colors.onPrimary} />
                <Text style={styles.addButtonText}>Add New</Text>
              </Pressable>
            </View>

            <FlatList
              data={categories}
              keyExtractor={(item) => item.id}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.list}
              ListEmptyComponent={
                <View style={styles.empty}>
                  <View style={styles.emptyIcon}>
                    <FolderOpen size={38} color={colors.primary} />
                  </View>
                  <Text style={styles.emptyTitle}>No categories yet</Text>
                  <Text style={styles.emptyText}>
                    Create your first category to organize your furniture
                    products.
                  </Text>

                  <Pressable
                    style={styles.emptyButton}
                    onPress={() => setShowForm(true)}
                  >
                    <Plus size={18} color={colors.onPrimary} />
                    <Text style={styles.addButtonText}>Create Category</Text>
                  </Pressable>
                </View>
              }
              renderItem={({ item, index }) => (
                <View style={styles.categoryRow}>
                  <View style={styles.categoryIcon}>
                    <Tag size={22} color={colors.primary} />
                  </View>

                  <View style={styles.categoryInfo}>
                    <Text style={styles.categoryIndex}>
                      CATEGORY {String(index + 1).padStart(2, "0")}
                    </Text>
                    <Text style={styles.categoryName}>{item.name}</Text>
                    <Text style={styles.categoryDescription} numberOfLines={2}>
                      {item.description?.trim() || "No description added"}
                    </Text>
                  </View>

                  <Pressable
                    style={styles.editButton}
                    onPress={() => handleEdit(item)}
                  >
                    <Pencil size={18} color={colors.primary} />
                  </Pressable>
                </View>
              )}
            />
          </View>
        </>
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

  header: {
    backgroundColor: colors.headerBackground,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 24,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },

  headerTop: {
    flexDirection: "row",
    alignItems: "center",
  },

  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.13)",
    alignItems: "center",
    justifyContent: "center",
  },

  headerText: {
    flex: 1,
    marginLeft: 13,
  },

  headerTitle: {
    color: colors.onPrimary,
    fontSize: 21,
    fontWeight: "700",
  },

  headerSubtitle: {
    color: colors.onHeader,
    fontSize: 12,
    marginTop: 4,
  },

  headerTag: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.13)",
    alignItems: "center",
    justifyContent: "center",
  },

  statsContainer: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.09)",
    borderRadius: 10,
    paddingVertical: 15,
    marginTop: 24,
  },

  statItem: {
    flex: 1,
    alignItems: "center",
  },

  statValue: {
    color: colors.onPrimary,
    fontSize: 23,
    fontWeight: "700",
  },

  statLabel: {
    color: colors.onHeader,
    fontSize: 11,
    marginTop: 4,
  },

  statDivider: {
    width: 1,
    backgroundColor: "rgba(255,255,255,0.2)",
  },

  content: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 24,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },

  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
  },

  sectionSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 4,
  },

  addButton: {
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 8,
    gap: 6,
  },

  addButtonText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: "600",
  },

  list: {
    paddingBottom: 25,
    flexGrow: 1,
  },

  categoryRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: 10,
    marginBottom: 11,
  },

  categoryIcon: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },

  categoryInfo: {
    flex: 1,
    marginLeft: 13,
  },

  categoryIndex: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1,
    color: colors.primary,
    marginBottom: 4,
  },

  categoryName: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
  },

  categoryDescription: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 4,
  },

  editButton: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },

  empty: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 30,
    paddingVertical: 65,
  },

  emptyIcon: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
    marginTop: 17,
  },

  emptyText: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 7,
  },

  emptyButton: {
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 8,
    marginTop: 20,
  },

  formHeader: {
    backgroundColor: colors.headerBackground,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 18,
  },

  formContent: {
    padding: 20,
  },

  formIntro: {
    alignItems: "center",
    marginTop: 15,
    marginBottom: 25,
  },

  formIcon: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },

  formIntroTitle: {
    fontSize: 19,
    fontWeight: "700",
    color: colors.text,
  },

  formIntroText: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 6,
    textAlign: "center",
  },

  form: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 18,
  },

  label: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.text,
    marginBottom: 9,
    marginTop: 12,
  },

  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 14,
    color: colors.text,
  },

  descriptionInput: {
    minHeight: 110,
  },

  formActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 25,
  },

  cancelButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 14,
    borderRadius: 8,
    backgroundColor: colors.surfaceSecondary,
  },

  cancelText: {
    color: colors.textSecondary,
    fontWeight: "600",
    fontSize: 13,
  },

  saveButton: {
    flex: 1.5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 14,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },

  saveText: {
    color: colors.onPrimary,
    fontWeight: "600",
    fontSize: 13,
  },
});
