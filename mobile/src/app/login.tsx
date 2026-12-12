import { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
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
import { router } from "expo-router";
import { AlertCircle, Eye, EyeOff } from "lucide-react-native";

import { getMyShop, login } from "@/services/auth";
import { saveAuthenticatedShop } from "@/database/database";
import { downloadShopData } from "@/services/download-shop-data";
import { refreshSubscriptionCache } from "@/services/subscription";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";

type FieldErrors = { email?: string; password?: string };

export default function LoginScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const passwordRef = useRef<React.ElementRef<typeof TextInput>>(null);

  function validate(): boolean {
    const errors: FieldErrors = {};

    if (!email.trim()) {
      errors.email = "Enter your email address.";
    } else if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      errors.email = "Enter a valid email address.";
    }

    if (!password) {
      errors.password = "Enter your password.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleLogin() {
    if (loading) return;

    setError("");

    if (!validate()) return;

    try {
      setLoading(true);

      // 1. Authenticate user
      setStatus("Signing in...");
      const result = await login(email.trim(), password);
      const user = result.data.user;

      // 2. Get shop information
      setStatus("Loading your shop...");
      const shop = await getMyShop();

      // 3. Save shop locally
      saveAuthenticatedShop(
        shop.id,
        shop.shop_name,
        user.full_name,
        shop.phone,
        shop.model_code_prefix,
        shop.email,
        shop.address,
      );

      // 4. Download subscription and save it in SQLite
      setStatus("Checking your subscription...");
      try {
        const subscription = await refreshSubscriptionCache();

        if (__DEV__) console.log("Subscription cache updated:", subscription);
      } catch (subscriptionError) {
        // Subscription refresh failure should not prevent login.
        console.warn(
          "Could not refresh subscription cache:",
          subscriptionError,
        );
      }

      // 5. Download shop data
      setStatus("Downloading your shop data...");
      const downloadResult = await downloadShopData(user.role);

      if (__DEV__) console.log("Shop data download result:", downloadResult);

      // 6. Open dashboard
      router.replace("/(tabs)");
    } catch (err) {
      console.error("Login error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
      setStatus("");
    }
  }

  const inputStyle = (hasError: boolean) => [
    styles.input,
    {
      backgroundColor: colors.inputBackground,
      borderColor: hasError ? colors.danger : colors.border,
      color: colors.text,
    },
  ];

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.content}>
            <View style={[styles.logo, { backgroundColor: colors.primary }]}>
              <Text style={styles.logoText}>SM</Text>
            </View>

            <Text style={[styles.title, { color: colors.text }]}>
              Welcome back
            </Text>

            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Log in to manage your furniture shop.
            </Text>

            <View
              style={[
                styles.form,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {error ? (
                <View style={styles.errorBox}>
                  <AlertCircle size={18} color={colors.danger} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Email address
              </Text>

              <TextInput
                style={inputStyle(!!fieldErrors.email)}
                placeholder="name@example.com"
                placeholderTextColor={colors.textSecondary}
                value={email}
                onChangeText={(value) => {
                  setEmail(value);
                  setError("");
                  setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                editable={!loading}
              />
              {fieldErrors.email ? (
                <Text style={styles.fieldError}>{fieldErrors.email}</Text>
              ) : null}

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Password
              </Text>

              <View style={styles.passwordWrapper}>
                <TextInput
                  ref={passwordRef}
                  style={[
                    inputStyle(!!fieldErrors.password),
                    styles.passwordInput,
                  ]}
                  placeholder="Enter your password"
                  placeholderTextColor={colors.textSecondary}
                  value={password}
                  onChangeText={(value) => {
                    setPassword(value);
                    setError("");
                    setFieldErrors((prev) => ({
                      ...prev,
                      password: undefined,
                    }));
                  }}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="password"
                  textContentType="password"
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                  editable={!loading}
                />

                <Pressable
                  style={styles.eyeButton}
                  onPress={() => setShowPassword((value) => !value)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPassword ? "Hide password" : "Show password"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={20} color={colors.textSecondary} />
                  ) : (
                    <Eye size={20} color={colors.textSecondary} />
                  )}
                </Pressable>
              </View>
              {fieldErrors.password ? (
                <Text style={styles.fieldError}>{fieldErrors.password}</Text>
              ) : null}

              <Pressable
                style={({ pressed }) => [
                  styles.button,
                  { backgroundColor: colors.primary },
                  pressed && styles.buttonPressed,
                  loading && styles.buttonDisabled,
                ]}
                onPress={handleLogin}
                disabled={loading}
                accessibilityRole="button"
                accessibilityState={{ disabled: loading, busy: loading }}
              >
                {loading ? (
                  <View style={styles.buttonLoading}>
                    <ActivityIndicator color={colors.onPrimary} />
                    <Text style={styles.buttonText}>
                      {status || "Please wait..."}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.buttonText}>Login</Text>
                )}
              </Pressable>

              {loading ? (
                <Text style={[styles.hint, { color: colors.textSecondary }]}>
                  Please keep the app open. This can take a moment on a slow
                  connection.
                </Text>
              ) : null}
            </View>

            <Text style={[styles.footer, { color: colors.textSecondary }]}>
              Your shop data is stored locally for offline access.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  content: { flexGrow: 1, justifyContent: "center", padding: 24 },

  logo: {
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 22,
  },
  logoText: { color: colors.onPrimary, fontSize: 23, fontWeight: "700" },
  title: { fontSize: 24, fontWeight: "700", textAlign: "center" },
  subtitle: {
    fontSize: 14,
    textAlign: "center",
    marginTop: 8,
    marginBottom: 28,
  },

  form: { padding: 20, borderRadius: 10, borderWidth: 1 },

  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: colors.dangerSoft,
    borderRadius: 8,
    padding: 12,
  },
  errorText: { flex: 1, color: colors.danger, fontSize: 13, lineHeight: 19 },

  label: { fontSize: 13, fontWeight: "600", marginBottom: 8, marginTop: 14 },
  input: {
    height: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 13,
    fontSize: 14,
  },
  fieldError: { color: colors.danger, fontSize: 12, marginTop: 6 },

  passwordWrapper: { justifyContent: "center" },
  passwordInput: { paddingRight: 46 },
  eyeButton: { position: "absolute", right: 13 },

  button: {
    height: 50,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24,
  },
  buttonPressed: { opacity: 0.8 },
  buttonDisabled: { opacity: 0.75 },
  buttonLoading: { flexDirection: "row", alignItems: "center", gap: 10 },
  buttonText: { color: colors.onPrimary, fontSize: 15, fontWeight: "700" },
  hint: { fontSize: 12, textAlign: "center", marginTop: 12, lineHeight: 18 },

  footer: { textAlign: "center", fontSize: 12, marginTop: 22 },
});
