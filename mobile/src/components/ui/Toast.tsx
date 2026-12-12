import { useMemo, useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, Pressable } from "react-native";
import {
  CheckCircle,
  AlertCircle,
  AlertTriangle,
  Info,
  X,
} from "lucide-react-native";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";


export type ToastType = "success" | "error" | "warning" | "info";

type Props = {
  visible: boolean;
  message: string;
  type?: ToastType;
  onHide: () => void;
};

const TOAST_ICONS = {
  success: CheckCircle,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

function getToastColor(type: ToastType, colors: ThemeColors) {
  switch (type) {
    case "success":
      return colors.success;
    case "error":
      return colors.danger;
    case "warning":
      return colors.warning;
    default:
      return colors.info;
  }
}

export default function Toast({
  visible,
  message,
  type = "success",
  onHide,
}: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const translateY = useRef(new Animated.Value(-100)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  const config = { color: getToastColor(type, colors), icon: TOAST_ICONS[type] };
  const Icon = config.icon;

  useEffect(() => {
    if (!visible) {
      return;
    }

    translateY.setValue(-100);
    opacity.setValue(0);

    Animated.parallel([
      Animated.timing(translateY, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: -100,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          onHide();
        }
      });
    }, 3000);

    return () => {
      clearTimeout(timer);
      translateY.stopAnimation();
      opacity.stopAnimation();
    };
  }, [visible, message, type, onHide, translateY, opacity]);

  if (!visible) return null;

  return (
    <Animated.View
      style={[
        styles.container,
        {
          opacity,
          transform: [{ translateY }],
          borderLeftColor: config.color,
        },
      ]}
    >
      <Icon size={23} color={config.color} />

      <Text style={styles.message}>{message}</Text>

      <Pressable onPress={onHide} hitSlop={10}>
        <X size={20} color={colors.textSecondary} />
      </Pressable>
    </Animated.View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: {
    position: "absolute",
    top: 55,
    left: 16,
    right: 16,
    zIndex: 9999,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderLeftWidth: 4,
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    elevation: 6,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  message: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: "500",
  },
});
