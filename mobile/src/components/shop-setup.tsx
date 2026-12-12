import { useMemo, useState } from "react";
import {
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

import { createShop } from "@/database/database";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";

type ShopSetupProps = {
  onSaved: () => void;
};

export default function ShopSetup({ onSaved }: ShopSetupProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [shopName, setShopName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);

  function handleSave() {
    if (!shopName.trim()) {
      Alert.alert("Required", "Please enter your shop name.");
      return;
    }

    if (!ownerName.trim()) {
      Alert.alert("Required", "Please enter the owner's name.");
      return;
    }

    if (!phone.trim()) {
      Alert.alert("Required", "Please enter your phone number.");
      return;
    }

    try {
      setSaving(true);

      createShop(shopName.trim(), ownerName.trim(), phone.trim());

      onSaved();
    } catch (error) {
      console.error("Shop setup error:", error);

      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Could not save shop details.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.logo}>
            <Text style={styles.logoText}>SM</Text>
          </View>

          <Text style={styles.title}>Welcome to Shop-Manage</Text>

          <Text style={styles.subtitle}>
            Let's set up your furniture shop. Your details will be saved on this
            device.
          </Text>

          <View style={styles.form}>
            <Text style={styles.label}>Shop Name</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Ahmed Furniture House"
              value={shopName}
              onChangeText={setShopName}
              autoCapitalize="words"
            />

            <Text style={styles.label}>Owner Name</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter owner's name"
              value={ownerName}
              onChangeText={setOwnerName}
              autoCapitalize="words"
            />

            <Text style={styles.label}>Phone Number</Text>
            <TextInput
              style={styles.input}
              placeholder="03XXXXXXXXX"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />

            <Pressable
              style={({ pressed }) => [
                styles.button,
                pressed && styles.buttonPressed,
                saving && styles.buttonDisabled,
              ]}
              onPress={handleSave}
              disabled={saving}
            >
              <Text style={styles.buttonText}>
                {saving ? "Saving..." : "Save and Continue"}
              </Text>
            </Pressable>
          </View>

          <Text style={styles.footer}>
            Your shop information is stored locally. Internet is not required.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  keyboard: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 22,
  },
  logoText: {
    color: colors.onPrimary,
    fontSize: 23,
    fontWeight: "700",
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 21,
    marginTop: 10,
    marginBottom: 30,
  },
  form: {
    backgroundColor: colors.surface,
    padding: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 8,
    marginTop: 14,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 13,
    fontSize: 14,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  button: {
    height: 50,
    backgroundColor: colors.primary,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 25,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: colors.onPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
  footer: {
    textAlign: "center",
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 22,
    lineHeight: 18,
  },
});
