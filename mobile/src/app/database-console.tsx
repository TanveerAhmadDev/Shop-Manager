import { useState } from "react";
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
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Play,
  RotateCcw,
  Terminal,
} from "lucide-react-native";

import * as Clipboard from "expo-clipboard";

import { db } from "@/database/database";
import { useTheme } from "@/theme/ThemeContext";

type QueryResult = {
  columns: string[];
  rows: Record<string, unknown>[];
  changes?: number;
  lastInsertRowId?: number;
  message: string;
  isError?: boolean;
};

const exampleQueries = [
  {
    label: "Tables",
    sql: `SELECT name
FROM sqlite_master
WHERE type = 'table'
ORDER BY name;`,
  },
  {
    label: "Products",
    sql: "SELECT * FROM products LIMIT 50;",
  },
  {
    label: "Inventory",
    sql: "SELECT * FROM inventory_items LIMIT 50;",
  },
  {
    label: "Purchases",
    sql: "SELECT * FROM purchases ORDER BY created_at DESC LIMIT 50;",
  },
  {
    label: "Sales",
    sql: "SELECT * FROM sales ORDER BY created_at DESC LIMIT 50;",
  },
  {
    label: "Subscription",
    sql: "SELECT * FROM subscription_cache;",
  },
  {
    label: "warranty_policies",
    sql: "SELECT * FROM warranty_policies;",
  },
  {
    label: "Customers",
    sql: "SELECT * FROM customers ORDER BY created_at DESC LIMIT 50;",
  },
  {
    label: "Customer Count",
    sql: "SELECT COUNT(*) AS total_customers FROM customers;",
  },
  {
    label: "Sync Queue",
    sql: "SELECT * FROM sync_queue ORDER BY created_at DESC;",
  },
];

function getFirstKeyword(sql: string) {
  const cleaned = sql
    .replace(/^\s*--.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .trim();

  return {
    cleaned,
    keyword: cleaned.match(/^([a-z]+)/i)?.[1]?.toUpperCase() ?? "",
  };
}

function isReadOnlyQuery(sql: string) {
  const { cleaned, keyword } = getFirstKeyword(sql);

  if (keyword === "SELECT" || keyword === "EXPLAIN" || keyword === "VALUES") {
    return true;
  }

  if (keyword === "PRAGMA") {
    return /^PRAGMA\s+(table_info|table_xinfo|table_list|database_list|foreign_key_list|index_list|index_info|index_xinfo|integrity_check|quick_check|compile_options|foreign_keys)\b/i.test(
      cleaned,
    );
  }

  return false;
}

function formatCell(value: unknown) {
  if (value === null || value === undefined) return "NULL";

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
}

export default function DatabaseConsoleScreen() {
  async function copyResult() {
    if (!result) return;

    try {
      const textToCopy =
        typeof result === "string" ? result : JSON.stringify(result, null, 2);

      await Clipboard.setStringAsync(textToCopy);

      Alert.alert("Copied", "Query results copied to clipboard.");
    } catch (error) {
      Alert.alert("Error", "Could not copy query results.");
    }
  }
  const { colors } = useTheme();
  const styles = createStyles(colors);

  const [query, setQuery] = useState(exampleQueries[0].sql);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<string[]>([]);

  function executeQuery() {
    const sql = query.trim();

    if (!sql) {
      Alert.alert("Empty query", "Please enter an SQL query first.");
      return;
    }

    const sqlWithoutTrailingSemicolon = sql.replace(/;\s*$/, "");

    if (sqlWithoutTrailingSemicolon.includes(";")) {
      Alert.alert(
        "Multiple statements",
        "Please execute one SQL statement at a time.",
      );
      return;
    }

    const readOnly = isReadOnlyQuery(sql);

    const run = () => {
      try {
        setLoading(true);
        setResult(null);

        const { keyword } = getFirstKeyword(sql);

        if (readOnly || keyword === "WITH") {
          const rows = db.getAllSync<Record<string, unknown>>(sql);

          const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

          setResult({
            columns,
            rows,
            message: `${rows.length} row(s) returned successfully.`,
          });
        } else {
          const response = db.runSync(sql);

          setResult({
            columns: [],
            rows: [],
            changes: response.changes,
            lastInsertRowId: response.lastInsertRowId,
            message: "SQL command executed successfully.",
          });
        }

        setHistory((previous) =>
          [sql, ...previous.filter((item) => item !== sql)].slice(0, 10),
        );
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown SQLite error.";

        setResult({
          columns: [],
          rows: [],
          message,
          isError: true,
        });
      } finally {
        setLoading(false);
      }
    };

    if (!readOnly) {
      Alert.alert(
        "Confirm SQL command",
        "This command may change your local shop database. Make sure you understand what it does before continuing.",
        [
          {
            text: "Cancel",
            style: "cancel",
          },
          {
            text: "Execute",
            style: "destructive",
            onPress: run,
          },
        ],
      );
      return;
    }

    run();
  }

  function clearResult() {
    setResult(null);
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <Terminal size={23} color={colors.primary} />
          </View>

          <View style={styles.headerText}>
            <Text style={styles.title}>SQLite Console</Text>
            <Text style={styles.subtitle}>
              Run SQL queries on your local Shop-Manage database.
            </Text>
          </View>
        </View>

        {/* Database information */}
        <View style={styles.databaseCard}>
          <View style={styles.databaseStatus}>
            <View style={styles.statusDot} />
            <Text style={styles.databaseStatusText}>
              Local database connected
            </Text>
          </View>

          <Text style={styles.databaseName}>shop_manage.db</Text>
          <Text style={styles.databaseDescription}>
            Queries run directly on this device.
          </Text>
        </View>

        {/* Examples */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick queries</Text>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.exampleRow}>
              {exampleQueries.map((item) => (
                <Pressable
                  key={item.label}
                  style={[
                    styles.exampleButton,
                    query === item.sql && styles.exampleButtonSelected,
                  ]}
                  onPress={() => {
                    setQuery(item.sql);
                    setResult(null);
                  }}
                >
                  <Text
                    style={[
                      styles.exampleButtonText,
                      query === item.sql && styles.exampleButtonTextSelected,
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </View>

        {/* SQL editor */}
        <View style={styles.editorSection}>
          <View style={styles.editorHeader}>
            <View style={styles.editorTitleRow}>
              <Terminal size={16} color={colors.primary} />
              <Text style={styles.editorTitle}>SQL Editor</Text>
            </View>

            <Pressable
              onPress={() => {
                setQuery("");
                setResult(null);
              }}
              style={styles.clearButton}
            >
              <RotateCcw size={14} color={colors.textSecondary} />
              <Text style={styles.clearButtonText}>Clear</Text>
            </Pressable>
          </View>

          <TextInput
            value={query}
            onChangeText={setQuery}
            multiline
            textAlignVertical="top"
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            placeholder="Write your SQL query here..."
            placeholderTextColor={colors.textSecondary}
            style={styles.editor}
          />

          <View style={styles.editorFooter}>
            <Text style={styles.editorHint}>
              SQLite · One statement at a time
            </Text>

            <Pressable
              disabled={loading}
              onPress={executeQuery}
              style={({ pressed }) => [
                styles.runButton,
                pressed && styles.pressed,
                loading && styles.disabledButton,
              ]}
            >
              {loading ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Play size={16} color={colors.onPrimary} fill="#FFFFFF" />
              )}

              <Text style={styles.runButtonText}>
                {loading ? "Running..." : "Run Query"}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Results */}
        <View style={styles.resultsSection}>
          <View style={styles.resultsHeader}>
            <Text style={styles.sectionTitle}>Query results</Text>

            {result && (
              <View style={styles.resultActions}>
                <Pressable onPress={copyResult}>
                  <Text style={styles.copyResultText}>Copy result</Text>
                </Pressable>

                <Pressable onPress={clearResult}>
                  <Text style={styles.clearResultText}>Clear results</Text>
                </Pressable>
              </View>
            )}
          </View>

          {!result ? (
            <View style={styles.emptyResult}>
              <Terminal size={28} color={colors.textSecondary} />
              <Text style={styles.emptyResultTitle}>No results yet</Text>
              <Text style={styles.emptyResultText}>
                Execute a query to see its output here.
              </Text>
            </View>
          ) : (
            <View style={styles.resultCard}>
              <View style={styles.resultStatus}>
                {result.isError ? (
                  <AlertTriangle size={17} color={colors.danger} />
                ) : (
                  <CheckCircle2 size={17} color={colors.success} />
                )}

                <Text
                  style={[
                    styles.resultMessage,
                    {
                      color: result.isError ? colors.danger : colors.success,
                    },
                  ]}
                >
                  {result.message}
                </Text>
              </View>

              {!result.isError && result.columns.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator
                  nestedScrollEnabled
                >
                  <View>
                    <View style={styles.tableRow}>
                      {result.columns.map((column) => (
                        <View key={column} style={styles.tableHeaderCell}>
                          <Text style={styles.tableHeaderText}>{column}</Text>
                        </View>
                      ))}
                    </View>

                    {result.rows.map((row, rowIndex) => (
                      <View key={rowIndex} style={styles.tableRow}>
                        {result.columns.map((column) => (
                          <View
                            key={`${rowIndex}-${column}`}
                            style={styles.tableCell}
                          >
                            <Text style={styles.tableCellText}>
                              {formatCell(row[column])}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ))}
                  </View>
                </ScrollView>
              )}

              {!result.isError && result.columns.length === 0 && (
                <View style={styles.commandResult}>
                  {result.changes !== undefined && (
                    <Text style={styles.commandResultText}>
                      Rows affected: {result.changes}
                    </Text>
                  )}

                  {result.lastInsertRowId !== undefined && (
                    <Text style={styles.commandResultText}>
                      Last inserted row ID: {result.lastInsertRowId}
                    </Text>
                  )}

                  {result.changes === 0 && (
                    <Text style={styles.commandResultText}>
                      No rows were changed.
                    </Text>
                  )}
                </View>
              )}
            </View>
          )}
        </View>

        {/* Query history */}
        {history.length > 0 && (
          <View style={styles.historySection}>
            <View style={styles.historyTitleRow}>
              <Clock size={17} color={colors.primary} />
              <Text style={styles.sectionTitle}>Recent queries</Text>
            </View>

            {history.map((item, index) => (
              <Pressable
                key={`${index}-${item}`}
                style={styles.historyItem}
                onPress={() => {
                  setQuery(item);
                  setResult(null);
                }}
              >
                <Text style={styles.historyQuery} numberOfLines={2}>
                  {item}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {/* Safety note */}
        <View style={styles.warningCard}>
          <AlertTriangle size={18} color={colors.danger} />

          <Text style={styles.warningText}>
            Be careful with UPDATE, DELETE, DROP, and ALTER commands. Changes
            affect your actual local database and may affect unsynced shop data.
            Always review a query before executing it.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: any) {
  return StyleSheet.create({
    resultActions: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: 20,
      marginTop: 10,
    },

    copyResultText: {
      color: colors.text,
      fontSize: 13,
      fontWeight: "600",
    },
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: 18,
      paddingTop: 15,
      paddingBottom: 35,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 20,
    },
    headerIcon: {
      width: 48,
      height: 48,
      borderRadius: 10,
      backgroundColor: colors.iconBackground,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 13,
    },
    headerText: {
      flex: 1,
    },
    title: {
      fontSize: 22,
      fontWeight: "700",
      color: colors.text,
    },
    subtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 4,
    },
    databaseCard: {
      padding: 16,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      marginBottom: 24,
    },
    databaseStatus: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.success,
    },
    databaseStatusText: {
      color: colors.success,
      fontSize: 11,
      fontWeight: "600",
    },
    databaseName: {
      fontSize: 17,
      fontWeight: "700",
      color: colors.text,
      marginTop: 10,
    },
    databaseDescription: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 4,
    },
    section: {
      marginBottom: 21,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.text,
      marginBottom: 12,
    },
    exampleRow: {
      flexDirection: "row",
      gap: 8,
    },
    exampleButton: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      paddingHorizontal: 15,
      paddingVertical: 10,
      borderRadius: 8,
    },
    exampleButtonSelected: {
      backgroundColor: colors.surfaceSecondary,
      borderColor: colors.primary,
    },
    exampleButtonText: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: "600",
    },
    exampleButtonTextSelected: {
      color: colors.primary,
    },
    editorSection: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 25,
    },
    editorHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    editorTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    editorTitle: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.text,
    },
    clearButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      padding: 5,
    },
    clearButtonText: {
      fontSize: 11,
      color: colors.textSecondary,
    },
    editor: {
      minHeight: 180,
      maxHeight: 300,
      backgroundColor: colors.inputBackground,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      padding: 13,
      color: colors.text,
      fontSize: 13,
      lineHeight: 21,
      fontFamily: "monospace",
    },
    editorFooter: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 13,
      gap: 8,
    },
    editorHint: {
      flex: 1,
      fontSize: 10,
      color: colors.textSecondary,
    },
    runButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 8,
    },
    runButtonText: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.onPrimary,
    },
    pressed: {
      opacity: 0.8,
    },
    disabledButton: {
      opacity: 0.6,
    },
    resultsSection: {
      marginBottom: 25,
    },
    resultsHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    clearResultText: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: "600",
    },
    emptyResult: {
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 30,
    },
    emptyResultTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
      marginTop: 10,
    },
    emptyResultText: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 5,
      textAlign: "center",
    },
    resultCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 12,
    },
    resultStatus: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginBottom: 12,
    },
    resultMessage: {
      flex: 1,
      fontSize: 12,
      fontWeight: "600",
    },
    tableRow: {
      flexDirection: "row",
    },
    tableHeaderCell: {
      width: 145,
      padding: 10,
      backgroundColor: colors.surfaceSecondary,
      borderRightWidth: 1,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    tableHeaderText: {
      fontSize: 11,
      fontWeight: "700",
      color: colors.text,
    },
    tableCell: {
      width: 145,
      padding: 10,
      borderRightWidth: 1,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    tableCellText: {
      fontSize: 11,
      color: colors.text,
    },
    commandResult: {
      padding: 12,
      backgroundColor: colors.surfaceSecondary,
      borderRadius: 8,
    },
    commandResultText: {
      fontSize: 12,
      color: colors.text,
      marginVertical: 3,
    },
    historySection: {
      marginBottom: 22,
    },
    historyTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    historyItem: {
      padding: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      marginBottom: 8,
    },
    historyQuery: {
      color: colors.textSecondary,
      fontSize: 11,
      fontFamily: "monospace",
    },
    warningCard: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
      padding: 13,
      backgroundColor: colors.surface,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    warningText: {
      flex: 1,
      fontSize: 11,
      lineHeight: 17,
      color: colors.textSecondary,
    },
  });
}
