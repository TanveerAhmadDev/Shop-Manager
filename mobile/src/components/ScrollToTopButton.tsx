import { ArrowUp } from "lucide-react-native";
import { Pressable, StyleSheet } from "react-native";

import { useTheme } from "@/theme/ThemeContext";

type ScrollToTopButtonProps = {
  visible: boolean;
  onPress: () => void;
};

export default function ScrollToTopButton({
  visible,
  onPress,
}: ScrollToTopButtonProps) {
  const { colors } = useTheme();

  if (!visible) return null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Scroll to top"
      hitSlop={8}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: colors.primary,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <ArrowUp size={21} color={colors.onPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: "absolute",
    right: 22,
    bottom: 25,
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    elevation: 5,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    zIndex: 10,
  },
});
