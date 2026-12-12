import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Package } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";
import { useMemo } from "react";

export default function SplashScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.logo}>
          <Package size={46} color={colors.onPrimary} strokeWidth={1.8} />
        </View>

        <Text style={styles.title}>SHOP-MANAGE</Text>

        <Text style={styles.subtitle}>Simple tools. Better business.</Text>
      </View>

      <View style={styles.bottom}>
        <ActivityIndicator size="small" color={colors.onHeader} />

        <Text style={styles.loadingText}>Preparing your workspace...</Text>

        <Text style={styles.footer}>YOUR BUSINESS, ORGANIZED</Text>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.headerBackground,
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 55,
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  logo: {
    width: 92,
    height: 92,
    borderRadius: 27,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  title: {
    color: colors.onHeader,
    fontSize: 25,
    fontWeight: "700",
    letterSpacing: 2,
  },
  subtitle: {
    color: colors.onHeaderMuted,
    fontSize: 13,
    fontWeight: "500",
    marginTop: 10,
  },
  bottom: {
    alignItems: "center",
  },
  loadingText: {
    color: colors.onHeaderMuted,
    fontSize: 12,
    marginTop: 12,
  },
  footer: {
    color: colors.onHeaderMuted,
    fontSize: 9,
    fontWeight: "600",
    letterSpacing: 2,
    marginTop: 35,
  },
});
