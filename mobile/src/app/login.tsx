import { router } from "expo-router";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  Mail,
  WifiOff,
} from "lucide-react-native";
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

import { saveAuthenticatedShop } from "@/database/database";
import { getMyShop, login } from "@/services/auth";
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
  const [focused, setFocused] = useState<"email" | "password" | null>(null);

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

  const inputWrapStyle = (field: "email" | "password", hasError: boolean) => [
    styles.inputWrap,
    {
      backgroundColor: colors.inputBackground,
      borderColor: hasError
        ? colors.danger
        : focused === field
          ? colors.primary
          : colors.border,
      borderWidth: focused === field || hasError ? 1.5 : 1,
    },
  ];

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.content}>
            {/* Brand */}
            <View style={styles.brand}>
              <View style={[styles.logo, { backgroundColor: colors.primary }]}>
                <Text style={styles.logoText}>SM</Text>
              </View>

              <Text
                style={[styles.title, { color: colors.text }]}
                accessibilityRole="header"
              >
                Welcome back
              </Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                Log in to manage your furniture shop.
              </Text>
            </View>

            {/* Form */}
            <View
              style={[
                styles.form,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {error ? (
                <View style={styles.errorBox} accessibilityRole="alert">
                  <AlertCircle size={18} color={colors.danger} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <Text style={[styles.label, { color: colors.text }]}>Email</Text>
              <View style={inputWrapStyle("email", !!fieldErrors.email)}>
                <Mail size={18} color={colors.textSecondary} />
                <TextInput
                  style={[styles.input, { color: colors.text }]}
                  placeholder="name@example.com"
                  placeholderTextColor={colors.textTertiary}
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    setError("");
                    setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  onFocus={() => setFocused("email")}
                  onBlur={() => setFocused(null)}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  editable={!loading}
                  accessibilityLabel="Email address"
                />
              </View>
              {fieldErrors.email ? (
                <Text style={styles.fieldError} accessibilityRole="alert">
                  {fieldErrors.email}
                </Text>
              ) : null}

              <Text style={[styles.label, { color: colors.text }]}>
                Password
              </Text>
              <View style={inputWrapStyle("password", !!fieldErrors.password)}>
                <Lock size={18} color={colors.textSecondary} />
                <TextInput
                  ref={passwordRef}
                  style={[styles.input, { color: colors.text }]}
                  placeholder="Enter your password"
                  placeholderTextColor={colors.textTertiary}
                  value={password}
                  onChangeText={(value) => {
                    setPassword(value);
                    setError("");
                    setFieldErrors((prev) => ({
                      ...prev,
                      password: undefined,
                    }));
                  }}
                  onFocus={() => setFocused("password")}
                  onBlur={() => setFocused(null)}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="password"
                  textContentType="password"
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                  editable={!loading}
                  accessibilityLabel="Password"
                />

                <Pressable
                  onPress={() => setShowPassword((value) => !value)}
                  hitSlop={12}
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
                <Text style={styles.fieldError} accessibilityRole="alert">
                  {fieldErrors.password}
                </Text>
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
                    <Text style={styles.buttonText} numberOfLines={1}>
                      {status || "Please wait..."}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.buttonText}>Log in</Text>
                )}
              </Pressable>

              {loading ? (
                <Text
                  style={[styles.hint, { color: colors.textSecondary }]}
                  accessibilityLiveRegion="polite"
                >
                  Keep the app open. This can take a moment on a slow
                  connection.
                </Text>
              ) : null}
            </View>

            <View style={styles.footerRow}>
              <WifiOff size={14} color={colors.textSecondary} />
              <Text style={[styles.footer, { color: colors.textSecondary }]}>
                Your shop data is saved on this phone, so it works offline.
              </Text>
            </View>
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
    content: {
      flexGrow: 1,
      justifyContent: "center",
      paddingHorizontal: 22,
      paddingVertical: 24,
      width: "100%",
      maxWidth: 480,
      alignSelf: "center",
    },

    brand: { alignItems: "center", marginBottom: 28 },
    logo: {
      width: 68,
      height: 68,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 20,
      ...Platform.select({
        ios: {
          shadowColor: colors.primary,
          shadowOpacity: 0.3,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
        },
        android: { elevation: 4 },
        default: {},
      }),
    },
    logoText: {
      color: colors.onPrimary,
      fontSize: 24,
      fontWeight: "700",
      letterSpacing: 0.5,
    },
    title: { fontSize: 28, fontWeight: "700", letterSpacing: -0.5 },
    subtitle: { fontSize: 15, marginTop: 6, textAlign: "center" },

    form: {
      padding: 20,
      borderRadius: 18,
      borderWidth: StyleSheet.hairlineWidth * 2,
    },

    errorBox: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
      backgroundColor: colors.dangerSoft,
      borderRadius: 12,
      padding: 12,
      marginBottom: 4,
    },
    errorText: { flex: 1, color: colors.danger, fontSize: 13, lineHeight: 19 },

    label: { fontSize: 13, fontWeight: "600", marginBottom: 8, marginTop: 14 },
    inputWrap: {
      minHeight: 50,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderRadius: 12,
      paddingHorizontal: 14,
    },
    input: {
      flex: 1,
      fontSize: 15,
      paddingVertical: Platform.OS === "ios" ? 14 : 10,
    },
    fieldError: { color: colors.danger, fontSize: 12, marginTop: 6 },

    button: {
      minHeight: 52,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 16,
      marginTop: 24,
    },
    buttonPressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
    buttonDisabled: { opacity: 0.8 },
    buttonLoading: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    buttonText: { color: colors.onPrimary, fontSize: 15, fontWeight: "700" },
    hint: { fontSize: 12, textAlign: "center", marginTop: 12, lineHeight: 18 },

    footerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
      marginTop: 22,
      paddingHorizontal: 10,
    },
    footer: { fontSize: 12, textAlign: "center", flexShrink: 1 },
  });
