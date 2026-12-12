import { router } from "expo-router";
import { ArrowLeft, ShieldCheck, Save } from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { createWarrantyPolicy } from "@/services/warranty-policy";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";


type DurationUnit = "days" | "months" | "years";

export default function NewWarrantyPolicyScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [name, setName] = useState("");
  const [hasDuration, setHasDuration] = useState(true);
  const [durationValue, setDurationValue] = useState("6");
  const [durationUnit, setDurationUnit] = useState<DurationUnit>("months");
  const [coverage, setCoverage] = useState("");
  const [exclusions, setExclusions] = useState("");
  const [terms, setTerms] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!name.trim()) {
      Alert.alert("Required", "Please enter a warranty policy name.");
      return;
    }

    let duration: number | null = null;

    if (hasDuration) {
      duration = Number(durationValue);

      if (!Number.isInteger(duration) || duration <= 0) {
        Alert.alert("Invalid Duration", "Enter a valid warranty duration.");
        return;
      }
    }

    try {
      setSaving(true);

      await createWarrantyPolicy({
        name: name.trim(),
        duration_value: duration,
        duration_unit: hasDuration ? durationUnit : null,
        coverage: coverage.trim() || null,
        exclusions: exclusions.trim() || null,
        terms: terms.trim() || null,
      });

      Alert.alert("Success", "Warranty policy created successfully.", [
        {
          text: "OK",
          onPress: () => router.back(),
        },
      ]);
    } catch (error) {
      Alert.alert(
        "Save Failed",
        error instanceof Error
          ? error.message
          : "Could not save warranty policy.",
      );
    } finally {
      setSaving(false);
    }
  }

  function selectDurationUnit(unit: DurationUnit) {
    setDurationUnit(unit);
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>

        <View>
          <Text style={styles.title}>New Warranty Policy</Text>
          <Text style={styles.subtitle}>Create a reusable policy</Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <View style={styles.infoCard}>
          <ShieldCheck size={23} color={colors.primary} />
          <Text style={styles.infoText}>
            Define warranty conditions that your shop can use when creating
            future sales.
          </Text>
        </View>

        <Text style={styles.sectionTitle}>POLICY INFORMATION</Text>

        <View style={styles.card}>
          <Text style={styles.label}>Policy Name *</Text>

          <TextInput
            style={styles.input}
            placeholder="e.g. Standard Furniture Warranty"
            placeholderTextColor={colors.textTertiary}
            value={name}
            onChangeText={setName}
          />

          <View style={styles.divider} />

          <Text style={styles.label}>Warranty Duration</Text>

          <Pressable
            style={styles.durationToggle}
            onPress={() => setHasDuration(!hasDuration)}
          >
            <View
              style={[styles.checkbox, !hasDuration && styles.checkboxSelected]}
            >
              {!hasDuration && <Text style={styles.checkmark}>✓</Text>}
            </View>

            <Text style={styles.toggleText}>No fixed warranty duration</Text>
          </Pressable>

          {hasDuration && (
            <>
              <Text style={styles.label}>Duration Value</Text>

              <TextInput
                style={styles.input}
                placeholder="Enter duration"
                placeholderTextColor={colors.textTertiary}
                keyboardType="number-pad"
                value={durationValue}
                onChangeText={setDurationValue}
              />

              <Text style={styles.label}>Duration Unit</Text>

              <View style={styles.unitRow}>
                {(["days", "months", "years"] as DurationUnit[]).map((unit) => (
                  <Pressable
                    key={unit}
                    onPress={() => selectDurationUnit(unit)}
                    style={[
                      styles.unitButton,
                      durationUnit === unit && styles.unitButtonSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.unitText,
                        durationUnit === unit && styles.unitTextSelected,
                      ]}
                    >
                      {unit.charAt(0).toUpperCase() + unit.slice(1)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </View>

        <Text style={styles.sectionTitle}>WARRANTY CONDITIONS</Text>

        <View style={styles.card}>
          <Text style={styles.label}>Coverage</Text>

          <TextInput
            style={[styles.input, styles.multiline]}
            placeholder="What does this warranty cover?"
            placeholderTextColor={colors.textTertiary}
            multiline
            value={coverage}
            onChangeText={setCoverage}
          />

          <View style={styles.divider} />

          <Text style={styles.label}>Exclusions</Text>

          <TextInput
            style={[styles.input, styles.multiline]}
            placeholder="What is not covered?"
            placeholderTextColor={colors.textTertiary}
            multiline
            value={exclusions}
            onChangeText={setExclusions}
          />

          <View style={styles.divider} />

          <Text style={styles.label}>Additional Terms</Text>

          <TextInput
            style={[styles.input, styles.multiline]}
            placeholder="Enter additional warranty conditions..."
            placeholderTextColor={colors.textTertiary}
            multiline
            value={terms}
            onChangeText={setTerms}
          />
        </View>

        <Pressable
          style={[styles.saveButton, saving && styles.disabledButton]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <>
              <Save size={19} color={colors.onPrimary} />
              <Text style={styles.saveButtonText}>Save Warranty Policy</Text>
            </>
          )}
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
    marginBottom: 23,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 20,
    fontWeight: "600",
    color: colors.text,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 3,
  },
  content: {
    paddingBottom: 35,
  },
  infoCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 8,
    padding: 15,
    marginBottom: 25,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    color: colors.text,
    lineHeight: 19,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.textSecondary,
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 24,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.text,
    marginBottom: 9,
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 13,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.text,
    marginBottom: 17,
  },
  multiline: {
    minHeight: 95,
    textAlignVertical: "top",
    paddingTop: 12,
  },
  divider: {
    height: 1,
    backgroundColor: colors.surfaceSecondary,
    marginBottom: 17,
  },
  durationToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 18,
  },
  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  checkmark: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: "600",
  },
  toggleText: {
    fontSize: 13,
    color: colors.text,
  },
  unitRow: {
    flexDirection: "row",
    gap: 9,
    marginBottom: 5,
  },
  unitButton: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  unitButtonSelected: {
    backgroundColor: colors.surfaceSecondary,
    borderColor: colors.primary,
  },
  unitText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  unitTextSelected: {
    color: colors.primary,
  },
  saveButton: {
    backgroundColor: colors.primary,
    paddingVertical: 16,
    borderRadius: 8,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 9,
  },
  saveButtonText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  disabledButton: {
    opacity: 0.65,
  },
});
