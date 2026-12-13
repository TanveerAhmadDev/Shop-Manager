import { useFocusEffect, useRouter } from "expo-router";
import {
  ArrowLeft,
  Check,
  FolderOpen,
  Pencil,
  Plus,
  Tag,
  X,
} from "lucide-react-native";
import { memo, useCallback, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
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
  createCategory,
  getCategories,
  updateCategory,
  type Category,
} from "@/database/product-database";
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
/*  Category card                                                              */
/* -------------------------------------------------------------------------- */

const CategoryCard = memo(function CategoryCard({
  item,
  colors,
  styles,
  onEdit,
}: {
  item: Category;
  colors: ThemeColors;
  styles: Styles;
  onEdit: (category: Category) => void;
}) {
  const description = item.description?.trim();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.name}. ${description || "No description"}`}
      accessibilityHint="Edits this category"
      android_ripple={{ color: colors.border }}
      onPress={() => onEdit(item)}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && Platform.OS === "ios" && styles.pressed,
      ]}
    >
      <View
        style={[styles.cardIcon, { backgroundColor: colors.iconBackground }]}
      >
        <Tag size={21} color={colors.primary} />
      </View>

      <View style={styles.flexShrink}>
        <Text
          style={[styles.cardName, { color: colors.text }]}
          numberOfLines={1}
        >
          {item.name}
        </Text>
        <Text
          style={[
            styles.cardDescription,
            { color: description ? colors.textSecondary : colors.textTertiary },
          ]}
          numberOfLines={2}
        >
          {description || "No description"}
        </Text>
      </View>

      <View
        style={[styles.editIcon, { backgroundColor: colors.iconBackground }]}
      >
        <Pencil size={16} color={colors.primary} />
      </View>
    </Pressable>
  );
});

/* -------------------------------------------------------------------------- */
/*  Screen                                                                     */
/* -------------------------------------------------------------------------- */

export default function CategoriesScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const router = useRouter();

  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const loadCategories = useCallback(() => {
    setCategories(getCategories());
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadCategories();
    }, [loadCategories]),
  );

  const resetForm = useCallback(() => {
    setName("");
    setDescription("");
    setEditingId(null);
    setShowForm(false);
  }, []);

  function handleSave() {
    if (!name.trim()) {
      Alert.alert("Name required", "Enter a name for this category.");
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
    } catch (error) {
      Alert.alert(
        "Couldn't save category",
        error instanceof Error
          ? error.message.includes("UNIQUE constraint")
            ? "A category with this name already exists."
            : error.message
          : "Something went wrong. Please try again.",
      );
    }
  }

  const handleEdit = useCallback((category: Category) => {
    setName(category.name);
    setDescription(category.description || "");
    setEditingId(category.id);
    setShowForm(true);
  }, []);

  const openNew = useCallback(() => {
    setName("");
    setDescription("");
    setEditingId(null);
    setShowForm(true);
  }, []);

  const withDescription = useMemo(
    () => categories.filter((item) => item.description?.trim()).length,
    [categories],
  );

  const renderItem = useCallback(
    ({ item }: { item: Category }) => (
      <CategoryCard
        item={item}
        colors={colors}
        styles={styles}
        onEdit={handleEdit}
      />
    ),
    [colors, styles, handleEdit],
  );

  const keyExtractor = useCallback((item: Category) => String(item.id), []);

  const listHeader = (
    <View>
      <View style={[styles.statsCard, { backgroundColor: colors.primary }]}>
        <Text style={styles.statsLabel}>Total categories</Text>
        <Text style={styles.statsValue}>{categories.length}</Text>
        <View style={styles.statsDivider} />
        <Text style={styles.statsSmall}>
          {withDescription} of {categories.length} have a description
        </Text>
      </View>

      <View style={styles.listHeading}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Your categories
        </Text>
        <Text style={[styles.count, { color: colors.textSecondary }]}>
          Tap one to edit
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
        <FolderOpen size={26} color={colors.primary} />
      </View>
      <Text style={[styles.emptyTitle, { color: colors.text }]}>
        No categories yet
      </Text>
      <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
        Group your furniture, for example Bedroom or Office, so products are
        easier to find.
      </Text>
      <Pressable
        onPress={openNew}
        style={({ pressed }) => [
          styles.emptyButton,
          { backgroundColor: colors.primary },
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
      >
        <Plus size={17} color={colors.onPrimary} />
        <Text style={styles.emptyButtonText}>Add category</Text>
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
          onPress={() => router.back()}
          style={styles.backButton}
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
            Categories
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Organize your furniture
          </Text>
        </View>

        <Pressable
          onPress={openNew}
          accessibilityRole="button"
          accessibilityLabel="Add category"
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

      <FlatList
        data={categories}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        initialNumToRender={10}
      />

      {/* Add / edit sheet */}
      <Modal
        visible={showForm}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={resetForm}
      >
        <KeyboardAvoidingView
          style={styles.sheetOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={resetForm}
            accessibilityLabel="Close form"
          />

          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View
              style={[styles.sheetHandle, { backgroundColor: colors.border }]}
            />

            <View style={styles.sheetHeader}>
              <View style={styles.flexShrink}>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>
                  {editingId ? "Edit category" : "New category"}
                </Text>
                <Text
                  style={[styles.subtitle, { color: colors.textSecondary }]}
                >
                  A name is required. The description is optional.
                </Text>
              </View>
              <Pressable
                onPress={resetForm}
                hitSlop={8}
                style={[
                  styles.closeButton,
                  { backgroundColor: colors.iconBackground },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <X size={19} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
              <Text style={[styles.label, { color: colors.text }]}>Name</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                placeholder="For example, Bedroom furniture"
                placeholderTextColor={colors.textTertiary}
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
                returnKeyType="next"
                autoFocus
              />

              <Text style={[styles.label, { color: colors.text }]}>
                Description
              </Text>
              <TextInput
                style={[
                  styles.input,
                  styles.descriptionInput,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                placeholder="What goes in this category?"
                placeholderTextColor={colors.textTertiary}
                value={description}
                onChangeText={setDescription}
                multiline
                textAlignVertical="top"
              />
            </ScrollView>

            <View style={styles.sheetActions}>
              <Pressable
                style={({ pressed }) => [
                  styles.cancelButton,
                  { borderColor: colors.border },
                  pressed && styles.pressed,
                ]}
                onPress={resetForm}
                accessibilityRole="button"
              >
                <Text style={[styles.cancelText, { color: colors.text }]}>
                  Cancel
                </Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.saveButton,
                  { backgroundColor: colors.primary },
                  pressed && styles.pressed,
                ]}
                onPress={handleSave}
                accessibilityRole="button"
              >
                <Check size={18} color={colors.onPrimary} />
                <Text style={styles.saveText}>
                  {editingId ? "Save changes" : "Add category"}
                </Text>
              </Pressable>
            </View>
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
    subtitle: { fontSize: 13, marginTop: 2 },
    addButton: {
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: 12,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    addButtonText: { color: colors.onPrimary, fontSize: 14, fontWeight: "600" },

    listContent: {
      paddingHorizontal: H_PAD,
      paddingTop: 4,
      paddingBottom: 40,
      flexGrow: 1,
    },

    statsCard: {
      borderRadius: 16,
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 14,
      marginBottom: 18,
      ...elevation,
    },
    statsLabel: { color: colors.onHeader, fontSize: 13, fontWeight: "500" },
    statsValue: {
      color: colors.onPrimary,
      fontSize: 34,
      fontWeight: "700",
      letterSpacing: -0.6,
      marginTop: 2,
      fontVariant: ["tabular-nums"],
    },
    statsDivider: {
      height: StyleSheet.hairlineWidth * 2,
      backgroundColor: "rgba(255,255,255,0.28)",
      marginVertical: 12,
    },
    statsSmall: { color: colors.onHeader, fontSize: 12 },

    listHeading: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    sectionTitle: { fontSize: 17, fontWeight: "700", letterSpacing: -0.2 },
    count: { fontSize: 12 },

    card: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 14,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth * 2,
      marginBottom: 12,
      overflow: Platform.OS === "android" ? "hidden" : "visible",
      ...elevation,
    },
    cardIcon: {
      width: 46,
      height: 46,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
    },
    cardName: { fontSize: 15, fontWeight: "600", letterSpacing: -0.1 },
    cardDescription: { fontSize: 12, marginTop: 3, lineHeight: 17 },
    editIcon: {
      width: 36,
      height: 36,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },

    emptyContainer: {
      alignItems: "center",
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth * 2,
      paddingVertical: 32,
      paddingHorizontal: 24,
    },
    emptyIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyTitle: { fontSize: 16, fontWeight: "700", marginTop: 14 },
    emptyText: {
      fontSize: 13,
      lineHeight: 19,
      textAlign: "center",
      marginTop: 6,
      maxWidth: 290,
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

    /* Sheet */
    sheetOverlay: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: "flex-end",
    },
    sheet: {
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: Platform.OS === "ios" ? 32 : 20,
      maxHeight: "90%",
    },
    sheetHandle: {
      width: 38,
      height: 4,
      borderRadius: 2,
      alignSelf: "center",
      marginBottom: 14,
    },
    sheetHeader: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 12,
      marginBottom: 6,
    },
    sheetTitle: { fontSize: 20, fontWeight: "700", letterSpacing: -0.3 },
    closeButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
    },
    label: { fontSize: 13, fontWeight: "600", marginBottom: 8, marginTop: 14 },
    input: {
      borderWidth: 1,
      borderRadius: 12,
      paddingHorizontal: 14,
      minHeight: 48,
      paddingVertical: Platform.OS === "ios" ? 13 : 10,
      fontSize: 15,
    },
    descriptionInput: { minHeight: 100 },
    sheetActions: { flexDirection: "row", gap: 10, marginTop: 20 },
    cancelButton: {
      flex: 1,
      minHeight: 48,
      borderRadius: 12,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    cancelText: { fontSize: 14, fontWeight: "600" },
    saveButton: {
      flex: 1.6,
      minHeight: 48,
      borderRadius: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
    },
    saveText: { color: colors.onPrimary, fontSize: 14, fontWeight: "600" },
  });
}
