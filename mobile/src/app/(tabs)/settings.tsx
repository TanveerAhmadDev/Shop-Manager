import Constants from "expo-constants";
import { router } from "expo-router";
import { useMemo } from "react";
import {
  Alert,
  Platform,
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
  Moon,
  Package,
  RefreshCw,
  ShoppingBag,
  Smartphone,
  Store,
  Sun,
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

/* -------------------------------------------------------------------------- */
/*  Types and data                                                             */
/* -------------------------------------------------------------------------- */

type Row = {
  title: string;
  description?: string;
  icon: LucideIcon;
  onPress?: () => void;
  danger?: boolean;
  comingSoon?: boolean;
};

type ThemeColors = ReturnType<typeof useTheme>["colors"];
type Styles = ReturnType<typeof createStyles>;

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

const themeOptions: { label: string; value: ThemeMode; Icon: LucideIcon }[] = [
  { label: "Light", value: "light", Icon: Sun },
  { label: "Dark", value: "dark", Icon: Moon },
  { label: "System", value: "system", Icon: Smartphone },
];

const appVersion = Constants.expoConfig?.version ?? "1.0.0";

const elevation = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  android: { elevation: 1 },
  default: {},
});

/* -------------------------------------------------------------------------- */
/*  Screen                                                                     */
/* -------------------------------------------------------------------------- */

export default function SettingsScreen() {
  const { mode, setMode, colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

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
      title: "Shop information",
      description: "Name, phone and address",
      icon: Store,
      onPress: () => router.push("/shop-profile"),
    },
    {
      title: "Data & backup",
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
          title: "SQL console",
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
      edges={["top"]}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <Text
          style={[styles.title, { color: colors.text }]}
          accessibilityRole="header"
        >
          Settings
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Manage your shop and the app
        </Text>

        <Section
          title="Shop management"
          items={managementItems}
          colors={colors}
          styles={styles}
        />
        <Section
          title="Application"
          items={applicationItems}
          colors={colors}
          styles={styles}
        />

        {/* Appearance */}
        <Text
          style={[styles.sectionTitle, { color: colors.textSecondary }]}
          accessibilityRole="header"
        >
          Appearance
        </Text>

        <View
          style={[
            styles.card,
            styles.appearanceCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.itemTitle, { color: colors.text }]}>Theme</Text>
          <Text
            style={[
              styles.description,
              styles.themeDescription,
              { color: colors.textSecondary },
            ]}
          >
            Choose how Shop-Manage looks on your device.
          </Text>

          <View
            style={[
              styles.segment,
              { backgroundColor: colors.inputBackground },
            ]}
            accessibilityRole="radiogroup"
          >
            {themeOptions.map(({ label, value, Icon }) => {
              const selected = mode === value;

              return (
                <Pressable
                  key={value}
                  onPress={() => setMode(value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, checked: selected }}
                  accessibilityLabel={`${label} theme`}
                  style={[
                    styles.segmentButton,
                    selected && { backgroundColor: colors.primary },
                  ]}
                >
                  <Icon
                    size={16}
                    color={selected ? colors.onPrimary : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.segmentText,
                      {
                        color: selected
                          ? colors.onPrimary
                          : colors.textSecondary,
                      },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {developerItems.length > 0 && (
          <Section
            title="Developer"
            items={developerItems}
            colors={colors}
            styles={styles}
          />
        )}

        <Section
          title="Account"
          colors={colors}
          styles={styles}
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
          Shop-Manage, version {appVersion}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

/* -------------------------------------------------------------------------- */
/*  Section                                                                    */
/* -------------------------------------------------------------------------- */

function Section({
  title,
  items,
  colors,
  styles,
}: {
  title: string;
  items: Row[];
  colors: ThemeColors;
  styles: Styles;
}) {
  return (
    <>
      <Text
        style={[styles.sectionTitle, { color: colors.textSecondary }]}
        accessibilityRole="header"
      >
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
              accessibilityLabel={[
                item.title,
                item.description,
                item.comingSoon ? "Coming soon" : null,
              ]
                .filter(Boolean)
                .join(". ")}
              android_ripple={disabled ? undefined : { color: colors.border }}
              style={({ pressed }) => [
                styles.item,
                index !== items.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth * 2,
                  borderBottomColor: colors.border,
                },
                pressed && Platform.OS === "ios" && { opacity: 0.6 },
                disabled && { opacity: 0.6 },
              ]}
            >
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor: item.danger
                      ? colors.dangerSoft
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
                    Coming soon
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

/* -------------------------------------------------------------------------- */
/*  Styles                                                                     */
/* -------------------------------------------------------------------------- */

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },
    scrollContent: {
      paddingHorizontal: 18,
      paddingBottom: 40,
    },

    title: {
      fontSize: 30,
      fontWeight: "700",
      letterSpacing: -0.5,
      marginTop: 12,
    },
    subtitle: {
      fontSize: 14,
      marginTop: 4,
      marginBottom: 24,
    },

    sectionTitle: {
      fontSize: 13,
      fontWeight: "600",
      marginBottom: 8,
      marginLeft: 4,
    },

    card: {
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth * 2,
      overflow: "hidden",
      marginBottom: 24,
      ...elevation,
    },

    item: {
      minHeight: 64,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 14,
      paddingVertical: 12,
      gap: 12,
    },
    iconBox: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
    },
    itemText: { flex: 1, minWidth: 0 },
    itemTitle: { fontSize: 15, fontWeight: "600" },
    description: { fontSize: 12, marginTop: 3, lineHeight: 17 },

    soonBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 20,
    },
    soonText: { fontSize: 11, fontWeight: "600" },

    /* Appearance */
    appearanceCard: { padding: 16 },
    themeDescription: { marginBottom: 14 },
    segment: {
      flexDirection: "row",
      padding: 4,
      borderRadius: 12,
      gap: 4,
    },
    segmentButton: {
      flex: 1,
      minHeight: 40,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      borderRadius: 9,
    },
    segmentText: { fontSize: 13, fontWeight: "600" },

    version: {
      textAlign: "center",
      fontSize: 12,
      marginTop: 4,
      color: colors.textSecondary,
    },
  });
}
