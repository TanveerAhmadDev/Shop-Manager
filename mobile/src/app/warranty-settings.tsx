import { router, useFocusEffect } from "expo-router";
import { ArrowLeft, ShieldCheck, Plus, RefreshCw } from "lucide-react-native";
import { useMemo, useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  getWarrantyPolicies,
  type WarrantyPolicy,
} from "@/services/warranty-policy";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";


export default function WarrantySettingsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [policies, setPolicies] = useState<WarrantyPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadPolicies = useCallback(async () => {
    try {
      const result = await getWarrantyPolicies();
      setPolicies(result);
    } catch (error) {
      Alert.alert(
        "Could Not Load Policies",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadPolicies();
    }, [loadPolicies]),
  );

  function getDuration(policy: WarrantyPolicy) {
    if (!policy.duration_value || !policy.duration_unit) {
      return "No fixed duration";
    }

    const unit = policy.duration_unit;

    return `${policy.duration_value} ${unit}`;
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>

        <View style={styles.headerText}>
          <Text style={styles.title}>Warranty Settings</Text>
          <Text style={styles.subtitle}>
            Manage your shop warranty policies
          </Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.infoCard}>
          <View style={styles.infoIcon}>
            <ShieldCheck size={25} color={colors.primary} />
          </View>

          <View style={styles.infoText}>
            <Text style={styles.infoTitle}>Your Warranty Policies</Text>
            <Text style={styles.infoDescription}>
              Create reusable warranty policies and apply one when making a
              sale.
            </Text>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>SAVED POLICIES</Text>

          <Pressable
            onPress={() => {
              setRefreshing(true);
              loadPolicies();
            }}
            style={styles.refreshButton}
            disabled={refreshing}
          >
            <RefreshCw size={17} color={colors.primary} />
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator
            size="large"
            color={colors.primary}
            style={styles.loader}
          />
        ) : policies.length === 0 ? (
          <View style={styles.emptyCard}>
            <ShieldCheck size={35} color={colors.textTertiary} />

            <Text style={styles.emptyTitle}>No Warranty Policies Yet</Text>

            <Text style={styles.emptyDescription}>
              Create your first warranty policy to use it on future sales.
            </Text>
          </View>
        ) : (
          policies.map((policy) => (
            <View key={policy.id} style={styles.policyCard}>
              <View style={styles.policyHeader}>
                <View style={styles.policyIcon}>
                  <ShieldCheck size={21} color={colors.primary} />
                </View>

                <View style={styles.policyTitleContainer}>
                  <Text style={styles.policyName}>{policy.name}</Text>
                  <Text style={styles.duration}>{getDuration(policy)}</Text>
                </View>

                <View
                  style={[
                    styles.statusBadge,
                    !policy.is_active && styles.inactiveBadge,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      !policy.is_active && styles.inactiveText,
                    ]}
                  >
                    {policy.is_active ? "Active" : "Inactive"}
                  </Text>
                </View>
              </View>

              {policy.coverage ? (
                <View style={styles.policySection}>
                  <Text style={styles.policyLabel}>COVERAGE</Text>
                  <Text style={styles.policyValue}>{policy.coverage}</Text>
                </View>
              ) : null}

              {policy.exclusions ? (
                <View style={styles.policySection}>
                  <Text style={styles.policyLabel}>EXCLUSIONS</Text>
                  <Text style={styles.policyValue}>{policy.exclusions}</Text>
                </View>
              ) : null}

              {policy.terms ? (
                <View style={styles.policySection}>
                  <Text style={styles.policyLabel}>TERMS</Text>
                  <Text style={styles.policyValue}>{policy.terms}</Text>
                </View>
              ) : null}
            </View>
          ))
        )}

        <Pressable
          style={styles.addButton}
          onPress={() => router.push("/warranty-settings/new")}
        >
          <Plus size={20} color={colors.onPrimary} />
          <Text style={styles.addButtonText}>Add Warranty Policy</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginTop: 12,
    marginBottom: 24,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 21,
    fontWeight: "600",
    color: colors.text,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 3,
  },
  content: {
    paddingBottom: 30,
  },
  infoCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    backgroundColor: colors.surface,
    padding: 17,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 27,
  },
  infoIcon: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  infoText: {
    flex: 1,
  },
  infoTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
  },
  infoDescription: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 18,
    marginTop: 4,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.textSecondary,
    letterSpacing: 0.8,
  },
  refreshButton: {
    width: 35,
    height: 35,
    borderRadius: 8,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  loader: {
    marginTop: 45,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 30,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
    marginTop: 13,
  },
  emptyDescription: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 19,
    marginTop: 6,
  },
  policyCard: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 12,
  },
  policyHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  policyIcon: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  policyTitleContainer: {
    flex: 1,
  },
  policyName: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
  },
  duration: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: "600",
    marginTop: 4,
  },
  statusBadge: {
    backgroundColor: colors.successSoft,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
  },
  inactiveBadge: {
    backgroundColor: colors.surfaceSecondary,
  },
  statusText: {
    color: colors.success,
    fontSize: 10,
    fontWeight: "600",
  },
  inactiveText: {
    color: colors.textSecondary,
  },
  policySection: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 14,
    paddingTop: 12,
  },
  policyLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: colors.textSecondary,
    letterSpacing: 0.6,
    marginBottom: 5,
  },
  policyValue: {
    fontSize: 13,
    color: colors.text,
    lineHeight: 20,
  },
  addButton: {
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    paddingVertical: 15,
    borderRadius: 8,
    marginTop: 15,
  },
  addButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.onPrimary,
  },
});
