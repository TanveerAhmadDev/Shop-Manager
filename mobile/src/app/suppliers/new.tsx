import { useMemo, useState } from "react";
import { router } from "expo-router";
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
import { SafeAreaView } from "react-native-safe-area-context";

import {
  ArrowLeft,
  Mail,
  MapPin,
  Phone,
  Plus,
  Truck,
  FileText,
} from "lucide-react-native";

import { addLocalSupplier, getShop } from "@/database/database";

import { useTheme, type ThemeColors } from "@/theme/ThemeContext";

export default function NewSupplierScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  const [saving, setSaving] = useState(false);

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

  const borderColor = colors.border;
  const mutedColor = colors.textSecondary;

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={["top"]}
    >
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
        >
          {/* Header */}
          <View style={styles.header}>
            <Pressable
              onPress={() => router.back()}
              style={[
                styles.backButton,
                { backgroundColor: colors.iconBackground },
              ]}
            >
              <ArrowLeft size={21} color={colors.text} />
            </Pressable>

            <View style={styles.headerText}>
              <Text style={[styles.heading, { color: colors.text }]}>
                Add Supplier
              </Text>

              <Text style={[styles.subtitle, { color: mutedColor }]}>
                Enter supplier information
              </Text>
            </View>
          </View>

          {/* Supplier icon */}
          <View
            style={[
              styles.introCard,
              {
                backgroundColor: colors.surface,
                borderColor,
              },
            ]}
          >
            <View
              style={[
                styles.introIcon,
                { backgroundColor: colors.iconBackground },
              ]}
            >
              <Truck size={27} color={colors.primary} />
            </View>

            <View style={styles.introText}>
              <Text style={[styles.introTitle, { color: colors.text }]}>
                Supplier Details
              </Text>

              <Text style={[styles.introDescription, { color: mutedColor }]}>
                Store contact details for your furniture suppliers.
              </Text>
            </View>
          </View>

          {/* Form */}
          <View
            style={[
              styles.formCard,
              {
                backgroundColor: colors.surface,
                borderColor,
              },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Basic Information
            </Text>

            {/* Supplier Name */}
            <Text style={[styles.inputLabel, { color: colors.text }]}>
              Supplier Name *
            </Text>

            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Enter supplier name"
              placeholderTextColor={mutedColor}
              autoCapitalize="words"
              returnKeyType="next"
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBackground,
                  borderColor,
                  color: colors.text,
                },
              ]}
            />

            {/* Phone */}
            <Text style={[styles.inputLabel, { color: colors.text }]}>
              Phone Number
            </Text>

            <View
              style={[
                styles.inputWithIcon,
                {
                  backgroundColor: colors.inputBackground,
                  borderColor,
                },
              ]}
            >
              <Phone size={18} color={mutedColor} />

              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="03XX XXXXXXX"
                placeholderTextColor={mutedColor}
                keyboardType="phone-pad"
                style={[styles.iconInput, { color: colors.text }]}
              />
            </View>

            {/* Email */}
            <Text style={[styles.inputLabel, { color: colors.text }]}>
              Email Address
            </Text>

            <View
              style={[
                styles.inputWithIcon,
                {
                  backgroundColor: colors.inputBackground,
                  borderColor,
                },
              ]}
            >
              <Mail size={18} color={mutedColor} />

              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="supplier@example.com"
                placeholderTextColor={mutedColor}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.iconInput, { color: colors.text }]}
              />
            </View>

            {/* Address */}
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
              <MapPin size={18} color={mutedColor} />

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

            {/* Notes */}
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
              <FileText size={18} color={mutedColor} />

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
          </View>

          {/* Offline information */}
          <View
            style={[
              styles.offlineNotice,
              { backgroundColor: colors.iconBackground },
            ]}
          >
            <View style={styles.offlineDot} />

            <Text style={[styles.offlineText, { color: colors.textSecondary }]}>
              Your supplier will be saved on this device and synchronized when
              an internet connection is available.
            </Text>
          </View>

          {/* Save button */}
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
                <Plus size={20} color={colors.onPrimary} />
                <Text style={styles.saveButtonText}>Save Supplier</Text>
              </>
            )}
          </Pressable>

          <View style={{ height: 25 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: {
    flex: 1,
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 30,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 22,
  },
  backButton: {
    width: 43,
    height: 43,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: {
    marginLeft: 13,
    flex: 1,
  },
  heading: {
    fontSize: 24,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 13,
    marginTop: 4,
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
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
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
