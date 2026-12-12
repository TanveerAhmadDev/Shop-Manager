import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ArrowLeft,
  Edit3,
  Mail,
  MapPin,
  Phone,
  Save,
  Truck,
  X,
} from "lucide-react-native";

import {
  getLocalSupplier,
  getShop,
  updateLocalSupplier,
  type LocalSupplier,
} from "@/database/database";
import { useTheme } from "@/theme/ThemeContext";

export default function SupplierDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const supplierId = Array.isArray(id) ? id[0] : id;

  const { colors } = useTheme();

  const [supplier, setSupplier] = useState<LocalSupplier | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [supplierName, setSupplierName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  const styles = createStyles(colors);

  // Load supplier from the active local shop.
  useFocusEffect(
    useCallback(() => {
      setLoading(true);

      try {
        const shop = getShop();

        if (!shop || !supplierId) {
          setSupplier(null);
          return;
        }

        const result = getLocalSupplier(shop.id, supplierId);
        setSupplier(result);
      } catch (error) {
        console.error("Failed to load supplier:", error);
        Alert.alert("Error", "Could not load supplier details.");
      } finally {
        setLoading(false);
      }
    }, [supplierId]),
  );

  // Fill the form with the supplier's current information.
  function startEditing() {
    if (!supplier) return;

    setSupplierName(supplier.supplier_name);
    setPhone(supplier.phone ?? "");
    setEmail(supplier.email ?? "");
    setAddress(supplier.address ?? "");
    setNotes(supplier.notes ?? "");

    setEditing(true);
  }

  function cancelEditing() {
    if (!supplier) return;

    setSupplierName(supplier.supplier_name);
    setPhone(supplier.phone ?? "");
    setEmail(supplier.email ?? "");
    setAddress(supplier.address ?? "");
    setNotes(supplier.notes ?? "");

    setEditing(false);
  }

  // Save changes locally. updateLocalSupplier also queues pending sync.
  function handleSave() {
    if (saving || !supplier) return;

    const trimmedName = supplierName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      Alert.alert("Required Field", "Please enter the supplier name.");
      return;
    }

    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      Alert.alert("Invalid Email", "Please enter a valid email address.");
      return;
    }

    const shop = getShop();

    if (!shop) {
      Alert.alert("Error", "No active shop was found.");
      return;
    }

    setSaving(true);

    try {
      const updatedSupplier = updateLocalSupplier(shop.id, supplier.id, {
        supplier_name: trimmedName,
        phone: phone.trim(),
        email: trimmedEmail,
        address: address.trim(),
        notes: notes.trim(),
      });

      setSupplier(updatedSupplier);
      setEditing(false);

      Alert.alert(
        "Supplier Updated",
        "Supplier details have been saved locally. Changes will sync when internet is available.",
      );
    } catch (error) {
      console.error("Failed to update supplier:", error);

      Alert.alert(
        "Save Failed",
        error instanceof Error ? error.message : "Could not update supplier.",
      );
    } finally {
      setSaving(false);
    }
  }

  function renderInput(
    label: string,
    value: string,
    onChangeText: (value: string) => void,
    placeholder: string,
    multiline = false,
    keyboardType: "default" | "phone-pad" | "email-address" = "default",
  ) {
    return (
      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>{label}</Text>

        <TextInput
          style={[styles.input, multiline && styles.multilineInput]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textSecondary}
          keyboardType={keyboardType}
          autoCapitalize={
            keyboardType === "email-address" ? "none" : "sentences"
          }
          multiline={multiline}
          textAlignVertical={multiline ? "top" : "center"}
        />
      </View>
    );
  }

  function renderDetail(
    icon: React.ReactNode,
    label: string,
    value: string | null,
  ) {
    if (!value?.trim()) return null;

    return (
      <View style={styles.detailRow}>
        <View style={styles.detailIcon}>{icon}</View>

        <View style={styles.detailContent}>
          <Text style={styles.detailLabel}>{label}</Text>
          <Text style={styles.detailValue}>{value}</Text>
        </View>
      </View>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading supplier...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!supplier) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <ArrowLeft size={22} color={colors.text} />
          </Pressable>

          <Text style={styles.headerTitle}>Supplier Details</Text>
        </View>

        <View style={styles.centerContent}>
          <Truck size={48} color={colors.textSecondary} />
          <Text style={styles.emptyTitle}>Supplier Not Found</Text>
          <Text style={styles.emptyDescription}>
            This supplier could not be found in the active shop.
          </Text>

          <Pressable style={styles.primaryButton} onPress={() => router.back()}>
            <Text style={styles.primaryButtonText}>Go Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Header */}
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <ArrowLeft size={22} color={colors.text} />
          </Pressable>

          <Text style={styles.headerTitle}>
            {editing ? "Edit Supplier" : "Supplier Details"}
          </Text>

          {!editing ? (
            <Pressable style={styles.headerAction} onPress={startEditing}>
              <Edit3 size={19} color={colors.primary} />
            </Pressable>
          ) : (
            <Pressable style={styles.headerAction} onPress={cancelEditing}>
              <X size={21} color={colors.text} />
            </Pressable>
          )}
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Supplier heading */}
          <View style={styles.profileCard}>
            <View style={styles.avatar}>
              <Truck size={30} color={colors.primary} />
            </View>

            <Text style={styles.supplierName}>{supplier.supplier_name}</Text>

            <View
              style={[
                styles.statusBadge,
                supplier.sync_status === "pending"
                  ? styles.pendingBadge
                  : styles.syncedBadge,
              ]}
            >
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor:
                      supplier.sync_status === "pending"
                        ? colors.danger
                        : colors.success,
                  },
                ]}
              />

              <Text
                style={[
                  styles.statusText,
                  {
                    color:
                      supplier.sync_status === "pending"
                        ? colors.danger
                        : colors.success,
                  },
                ]}
              >
                {supplier.sync_status === "pending" ? "Pending Sync" : "Synced"}
              </Text>
            </View>
          </View>

          {editing ? (
            <>
              {/* Edit form */}
              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Supplier Information</Text>

                {renderInput(
                  "Supplier Name *",
                  supplierName,
                  setSupplierName,
                  "Enter supplier name",
                )}

                {renderInput(
                  "Phone Number",
                  phone,
                  setPhone,
                  "Enter phone number",
                  false,
                  "phone-pad",
                )}

                {renderInput(
                  "Email Address",
                  email,
                  setEmail,
                  "Enter email address",
                  false,
                  "email-address",
                )}

                {renderInput(
                  "Address",
                  address,
                  setAddress,
                  "Enter supplier address",
                  true,
                )}

                {renderInput(
                  "Notes",
                  notes,
                  setNotes,
                  "Additional information about supplier",
                  true,
                )}
              </View>

              <Pressable
                style={[styles.primaryButton, saving && styles.disabledButton]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <>
                    <Save size={19} color={colors.onPrimary} />
                    <Text style={styles.primaryButtonText}>Save Changes</Text>
                  </>
                )}
              </Pressable>

              <Pressable
                style={styles.cancelButton}
                onPress={cancelEditing}
                disabled={saving}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </Pressable>
            </>
          ) : (
            <>
              {/* Read-only supplier information */}
              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Contact Information</Text>

                {renderDetail(
                  <Phone size={19} color={colors.primary} />,
                  "Phone Number",
                  supplier.phone,
                )}

                {renderDetail(
                  <Mail size={19} color={colors.primary} />,
                  "Email Address",
                  supplier.email,
                )}

                {renderDetail(
                  <MapPin size={19} color={colors.primary} />,
                  "Address",
                  supplier.address,
                )}

                {!supplier.phone && !supplier.email && !supplier.address && (
                  <Text style={styles.emptyDescription}>
                    No contact information has been added.
                  </Text>
                )}
              </View>

              {supplier.notes ? (
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>Notes</Text>
                  <Text style={styles.notesText}>{supplier.notes}</Text>
                </View>
              ) : null}

              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Record Information</Text>

                <View style={styles.recordRow}>
                  <Text style={styles.recordLabel}>Created</Text>
                  <Text style={styles.recordValue}>
                    {supplier.created_at
                      ? new Date(supplier.created_at).toLocaleDateString()
                      : "—"}
                  </Text>
                </View>

                <View style={styles.recordRow}>
                  <Text style={styles.recordLabel}>Last Updated</Text>
                  <Text style={styles.recordValue}>
                    {supplier.updated_at
                      ? new Date(supplier.updated_at).toLocaleDateString()
                      : "—"}
                  </Text>
                </View>
              </View>

              <Pressable style={styles.primaryButton} onPress={startEditing}>
                <Edit3 size={19} color={colors.onPrimary} />
                <Text style={styles.primaryButtonText}>Edit Supplier</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(colors: ReturnType<typeof useTheme>["colors"]) {
  return StyleSheet.create({
    flex: {
      flex: 1,
    },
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
      backgroundColor: colors.background,
    },
    backButton: {
      width: 42,
      height: 42,
      borderRadius: 8,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
    },
    headerTitle: {
      flex: 1,
      marginLeft: 14,
      fontSize: 18,
      fontWeight: "600",
      color: colors.text,
    },
    headerAction: {
      width: 42,
      height: 42,
      borderRadius: 8,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
    },
    scrollContent: {
      padding: 16,
      paddingBottom: 35,
    },
    centerContent: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 24,
    },
    loadingText: {
      color: colors.textSecondary,
      marginTop: 12,
      fontSize: 14,
    },
    emptyTitle: {
      fontSize: 19,
      fontWeight: "600",
      color: colors.text,
      marginTop: 16,
    },
    emptyDescription: {
      fontSize: 14,
      color: colors.textSecondary,
      textAlign: "center",
      lineHeight: 21,
      marginTop: 8,
    },
    profileCard: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      padding: 22,
      marginBottom: 16,
    },
    avatar: {
      width: 68,
      height: 68,
      borderRadius: 22,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 12,
    },
    supplierName: {
      fontSize: 21,
      fontWeight: "600",
      color: colors.text,
      textAlign: "center",
    },
    statusBadge: {
      flexDirection: "row",
      alignItems: "center",
      borderRadius: 20,
      paddingHorizontal: 12,
      paddingVertical: 6,
      marginTop: 12,
    },
    pendingBadge: {
      backgroundColor: colors.surfaceSecondary,
    },
    syncedBadge: {
      backgroundColor: colors.surfaceSecondary,
    },
    statusDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      marginRight: 7,
    },
    statusText: {
      fontSize: 12,
      fontWeight: "600",
    },
    sectionCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 16,
      marginBottom: 16,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colors.text,
      marginBottom: 16,
    },
    detailRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 11,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    detailIcon: {
      width: 40,
      height: 40,
      borderRadius: 8,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 12,
    },
    detailContent: {
      flex: 1,
    },
    detailLabel: {
      fontSize: 12,
      color: colors.textSecondary,
      marginBottom: 4,
    },
    detailValue: {
      fontSize: 14,
      color: colors.text,
      fontWeight: "500",
    },
    notesText: {
      fontSize: 14,
      color: colors.text,
      lineHeight: 22,
    },
    recordRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      paddingVertical: 9,
    },
    recordLabel: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    recordValue: {
      fontSize: 13,
      color: colors.text,
      fontWeight: "500",
    },
    inputGroup: {
      marginBottom: 16,
    },
    inputLabel: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
      marginBottom: 8,
    },
    input: {
      minHeight: 48,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 13,
      fontSize: 14,
      color: colors.text,
      backgroundColor: colors.inputBackground,
    },
    multilineInput: {
      minHeight: 95,
      paddingTop: 13,
    },
    primaryButton: {
      minHeight: 52,
      backgroundColor: colors.primary,
      borderRadius: 8,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 9,
      paddingHorizontal: 18,
      marginTop: 4,
    },
    primaryButtonText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: "600",
    },
    disabledButton: {
      opacity: 0.6,
    },
    cancelButton: {
      minHeight: 48,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 8,
    },
    cancelButtonText: {
      color: colors.textSecondary,
      fontSize: 14,
      fontWeight: "600",
    },
  });
}
