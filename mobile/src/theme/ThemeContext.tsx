import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useColorScheme } from "react-native";

export type ThemeMode = "light" | "dark" | "system";

export type ThemeColors = {
  /* Brand */
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  onPrimary: string;

  /* Surfaces */
  background: string;
  surface: string;
  surfaceSecondary: string;
  surfaceElevated: string;
  inputBackground: string;
  iconBackground: string;
  headerBackground: string;
  onHeader: string;
  onHeaderMuted: string;
  overlay: string;

  /* Text + lines */
  text: string;
  textSecondary: string;
  textTertiary: string;
  border: string;
  borderStrong: string;

  /* Status */
  danger: string;
  dangerSoft: string;
  dangerSolid: string;
  success: string;
  successSoft: string;
  successSolid: string;
  warning: string;
  warningSoft: string;
  info: string;
  infoSoft: string;
};

/**
 * Light: warm paper neutrals + a confident blue accent (Pinterest-style).
 * Pure #000 / #FFF are avoided for large areas so the UI feels calmer.
 */
const lightColors: ThemeColors = {
  primary: "#2563EB",
  primaryPressed: "#1D4ED8",
  primarySoft: "#E8EFFD",
  onPrimary: "#FFFFFF",

  background: "#F6F5F3",
  surface: "#FFFFFF",
  surfaceSecondary: "#EFEEEB",
  surfaceElevated: "#FFFFFF",
  inputBackground: "#FFFFFF",
  iconBackground: "#F1EFEC",
  headerBackground: "#211F1E",
  onHeader: "#FFFFFF",
  onHeaderMuted: "#B9B5B0",
  overlay: "rgba(17,16,15,0.5)",

  text: "#111111",
  textSecondary: "#6A6762",
  textTertiary: "#9A968F",
  border: "#E3E1DD",
  borderStrong: "#CFCCC6",

  danger: "#C5221F",
  dangerSoft: "#FDECEA",
  dangerSolid: "#C5221F",
  success: "#0F7B45",
  successSoft: "#E7F6EE",
  successSolid: "#0F7B45",
  warning: "#B45309",
  warningSoft: "#FFF4DE",
  info: "#1D5FD1",
  infoSoft: "#E8F0FD",
};

/**
 * Dark: warm charcoal (not pure black), layered surfaces for depth,
 * softer off-white text, and a slightly lifted blue so it stays readable.
 */
const darkColors: ThemeColors = {
  primary: "#3B82F6",
  primaryPressed: "#2F6FE0",
  primarySoft: "#16233F",
  onPrimary: "#FFFFFF",

  background: "#121110",
  surface: "#1C1B1A",
  surfaceSecondary: "#262523",
  surfaceElevated: "#2D2B29",
  inputBackground: "#1C1B1A",
  iconBackground: "#2A2826",
  headerBackground: "#1C1B1A",
  onHeader: "#F4F2EF",
  onHeaderMuted: "#A09B95",
  overlay: "rgba(0,0,0,0.65)",

  text: "#F4F2EF",
  textSecondary: "#A8A39D",
  textTertiary: "#8F8A84",
  border: "#33312F",
  borderStrong: "#47443F",

  danger: "#FF6B6B",
  dangerSoft: "#3B1E1E",
  dangerSolid: "#D13A3A",
  success: "#4CC38A",
  successSoft: "#16301F",
  successSolid: "#1E9E5E",
  warning: "#F0A64A",
  warningSoft: "#3A2B14",
  info: "#6EA2FF",
  infoSoft: "#17263F",
};

type ThemeContextType = {
  mode: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  setMode: (mode: ThemeMode) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const STORAGE_KEY = "shop_manage_theme";

type Props = {
  children: ReactNode;
};

export function ThemeProvider({ children }: Props) {
  const systemScheme = useColorScheme();

  const [mode, setModeState] = useState<ThemeMode>("system");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    async function loadTheme() {
      try {
        const savedTheme = await AsyncStorage.getItem(STORAGE_KEY);

        if (
          savedTheme === "light" ||
          savedTheme === "dark" ||
          savedTheme === "system"
        ) {
          setModeState(savedTheme);
        }
      } catch (error) {
        console.error("Could not load theme preference:", error);
      } finally {
        setLoaded(true);
      }
    }

    loadTheme();
  }, []);

  const setMode = useCallback(async (newMode: ThemeMode) => {
    setModeState(newMode);

    try {
      await AsyncStorage.setItem(STORAGE_KEY, newMode);
    } catch (error) {
      console.error("Could not save theme preference:", error);
    }
  }, []);

  const isDark = mode === "system" ? systemScheme === "dark" : mode === "dark";

  const colors = isDark ? darkColors : lightColors;

  if (!loaded) {
    return null;
  }

  return (
    <ThemeContext.Provider
      value={{
        mode,
        isDark,
        colors,
        setMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }

  return context;
}
