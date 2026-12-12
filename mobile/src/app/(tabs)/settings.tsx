import Constants from "expo-constants";
import { router } from "expo-router";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  ChevronRight,
  Database,
  Info,
  LogOut,
  Package,
  RefreshCw,
  ShoppingBag,
  Store,
  Tags,
  Terminal,
  Trash2,
  Truck,
  Users,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";

import { clearSession } from "@/services/auth";
import { useTheme, type ThemeMode } from "@/theme/ThemeContext";
import { clearLocalDatabase } from "@/database/database";

type Row = {
  title: string;
  description?: string;
  icon: LucideIcon;
  onPress?: () => void;
  danger?: boolean;
  comingSoon?: boolean;
};

type ThemeColors = ReturnType<typeof useTheme>["colors"];

const managementItems: Row[] = [
  {
    title: "Purchases",
    description: "Stock you have bought",
    icon: ShoppingBag,
    onPress: () => router.push("/purchases"),
  },
  {
    title: "Products",
    description: "Your product catalogue",
    icon: Package,
    onPress: () => router.push("/products"),
  },
  {
    title: "Categories",
    description: "Organize your products",
    icon: Tags,
    onPress: () => router.push("/categories"),
  },
  {
    title: "Customers",
    description: "Customer records",
    icon: Users,
    onPress: () => router.push("/customers"),
  },
  {
    title: "Suppliers",
    description: "Manage your furniture suppliers",
    icon: Truck,
    onPress: () => router.push("/suppliers"),
  },
];

const themeOptions: { label: string; value: ThemeMode }[] = [
  { label: "Light", value: "light" },
  { label: "Dark", value: "dark" },
  { label: "System", value: "system" },
];

const appVersion = Constants.expoConfig?.version ?? "1.0.0";

export default function SettingsScreen() {
  const { mode, setMode, colors } = useTheme();

  const handleLogout = () => {
    Alert.alert(
      "Logout",
      "Are you sure you want to log out? All local shop data, including unsynced records, will be permanently deleted from this device.",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Logout",
          style: "destructive",
          onPress: async () => {
            try {
              // Clear all local SQLite data.
              await clearLocalDatabase();

              // Clear authentication session.
              await clearSession();

              // Navigate to login.
              router.replace("/login");
            } catch (error) {
              console.error("Logout error:", error);

              Alert.alert(
                "Logout Failed",
                "Could not completely clear local data and your login session. Please try again.",
              );
            }
          },
        },
      ],
    );
  };

  const handleDeleteAll = () => {
    Alert.alert(
      "Delete all local data?",
      "This permanently removes every product, customer, purchase and sale stored on this phone. Anything that has not been synced to the cloud will be lost forever.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete everything",
          style: "destructive",
          onPress: async () => {
            try {
              await clearLocalDatabase();

              Alert.alert("Done", "All local data has been deleted.", [
                { text: "OK", onPress: () => router.replace("/") },
              ]);
            } catch (error) {
              console.error("Clear database error:", error);
              Alert.alert(
                "Could not delete data",
                "Something went wrong. Nothing was changed, please try again.",
              );
            }
          },
        },
      ],
    );
  };

  const applicationItems: Row[] = [
    {
      title: "Shop Information",
      description: "Name, phone and address",
      icon: Store,
      onPress: () => router.push("/shop-profile"),
    },
    {
      title: "Data & Backup",
      description: "Manage your local shop data",
      icon: Database,
      comingSoon: true,
    },
    {
      title: "Sync",
      description: "Manage cloud synchronization",
      icon: RefreshCw,
      comingSoon: true,
    },
    {
      title: "About",
      description: "App information and version",
      icon: Info,
      comingSoon: true,
    },
  ];

  // Developer tools are hidden in release builds
  const developerItems: Row[] = __DEV__
    ? [
        {
          title: "SQL Console",
          description: "Run queries on the local database",
          icon: Terminal,
          onPress: () => router.push("/database-console"),
        },
        {
          title: "Delete all local data",
          description: "Permanently erase data stored on this phone",
          icon: Trash2,
          onPress: handleDeleteAll,
          danger: true,
        },
      ]
    : [];

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Manage your shop and application.
        </Text>

        <Section
          title="SHOP MANAGEMENT"
          items={managementItems}
          colors={colors}
        />
        <Section title="APPLICATION" items={applicationItems} colors={colors} />

        {/* Appearance */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          APPEARANCE
        </Text>

        <View
          style={[
            styles.card,
            styles.appearanceCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.itemTitle, { color: colors.text }]}>
            Theme Mode
          </Text>

          <Text
            style={[
              styles.description,
              styles.themeDescription,
              { color: colors.textSecondary },
            ]}
          >
            Choose how Shop-Manage looks on your device.
          </Text>

          <View style={styles.themeOptions}>
            {themeOptions.map((option) => {
              const selected = mode === option.value;

              return (
                <Pressable
                  key={option.value}
                  onPress={() => setMode(option.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[
                    styles.themeButton,
                    {
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected
                        ? colors.iconBackground
                        : colors.background,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.themeButtonText,
                      {
                        color: selected ? colors.primary : colors.textSecondary,
                      },
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {developerItems.length > 0 && (
          <Section title="DEVELOPER" items={developerItems} colors={colors} />
        )}

        <Section
          title="ACCOUNT"
          colors={colors}
          items={[
            {
              title: "Logout",
              description: "Sign out of your account",
              icon: LogOut,
              onPress: handleLogout,
              danger: true,
            },
          ]}
        />

        <Text style={[styles.version, { color: colors.textSecondary }]}>
          Shop-Manage · Version {appVersion}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({
  title,
  items,
  colors,
}: {
  title: string;
  items: Row[];
  colors: ThemeColors;
}) {
  return (
    <>
      <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
        {title}
      </Text>

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {items.map((item, index) => {
          const Icon = item.icon;
          const disabled = !item.onPress;

          return (
            <Pressable
              key={item.title}
              disabled={disabled}
              onPress={item.onPress}
              accessibilityRole="button"
              accessibilityState={{ disabled }}
              accessibilityLabel={
                item.description
                  ? `${item.title}. ${item.description}`
                  : item.title
              }
              style={({ pressed }) => [
                styles.item,
                index !== items.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: colors.border,
                },
                pressed && { opacity: 0.6 },
                disabled && { opacity: 0.55 },
              ]}
            >
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor: item.danger
                      ? colors.surfaceSecondary
                      : colors.iconBackground,
                  },
                ]}
              >
                <Icon
                  size={20}
                  color={item.danger ? colors.danger : colors.primary}
                />
              </View>

              <View style={styles.itemText}>
                <Text
                  style={[
                    styles.itemTitle,
                    { color: item.danger ? colors.danger : colors.text },
                  ]}
                >
                  {item.title}
                </Text>

                {item.description ? (
                  <Text
                    style={[
                      styles.description,
                      { color: colors.textSecondary },
                    ]}
                  >
                    {item.description}
                  </Text>
                ) : null}
              </View>

              {item.comingSoon ? (
                <View
                  style={[
                    styles.soonBadge,
                    { backgroundColor: colors.iconBackground },
                  ]}
                >
                  <Text style={[styles.soonText, { color: colors.primary }]}>
                    Soon
                  </Text>
                </View>
              ) : (
                <ChevronRight size={19} color={colors.textSecondary} />
              )}
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 18,
  },
  scrollContent: {
    paddingBottom: 30,
  },
  title: {
    fontSize: 26,
    fontWeight: "600",
    marginTop: 12,
  },
  subtitle: {
    fontSize: 14,
    marginTop: 5,
    marginBottom: 28,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.8,
    marginBottom: 10,
    marginTop: 8,
  },
  card: {
    borderRadius: 10,
    borderWidth: 1,
    overflow: "hidden",
    marginBottom: 24,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  itemText: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  description: {
    fontSize: 12,
    marginTop: 4,
  },
  soonBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 20,
  },
  soonText: {
    fontSize: 10,
    fontWeight: "600",
  },
  appearanceCard: {
    padding: 16,
  },
  themeDescription: {
    marginBottom: 16,
  },
  themeOptions: {
    flexDirection: "row",
    gap: 8,
  },
  themeButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    borderRadius: 8,
    borderWidth: 1,
  },
  themeButtonText: {
    fontSize: 13,
    fontWeight: "600",
  },
  version: {
    textAlign: "center",
    fontSize: 12,
    marginTop: 4,
  },
});
