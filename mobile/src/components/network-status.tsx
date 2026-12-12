import NetInfo from "@react-native-community/netinfo";
import { Wifi, WifiOff } from "lucide-react-native";
import { useMemo, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";

export default function NetworkStatus() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [isOnline, setIsOnline] = useState<boolean | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOnline(
        Boolean(state.isConnected && state.isInternetReachable !== false),
      );
    });

    return unsubscribe;
  }, []);

  if (isOnline === null) {
    return null;
  }

  return (
    <View style={[styles.badge, isOnline ? styles.online : styles.offline]}>
      {isOnline ? (
        <Wifi size={14} color={colors.success} />
      ) : (
        <WifiOff size={14} color={colors.danger} />
      )}

      <Text
        style={[styles.text, isOnline ? styles.onlineText : styles.offlineText]}
      >
        {isOnline ? "Online" : "Offline"}
      </Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  online: {
    backgroundColor: colors.successSoft,
  },
  offline: {
    backgroundColor: colors.dangerSoft,
  },
  text: {
    fontSize: 11,
    fontWeight: "600",
  },
  onlineText: {
    color: colors.success,
  },
  offlineText: {
    color: colors.danger,
  },
});
