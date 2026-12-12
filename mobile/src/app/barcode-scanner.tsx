import { CameraView, useCameraPermissions } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { setScannedInventoryId } from "@/services/barcode-scan-result";
import { ArrowLeft, Camera, Search } from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { getInventoryItemByModelNumber } from "@/database/inventory-database";
import { useToast } from "@/components/ui/ToastProvider";
import { useAudioPlayer } from "expo-audio";
import { useTheme, type ThemeColors } from "@/theme/ThemeContext";

export default function BarcodeScannerScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const { showToast } = useToast();
  const player = useAudioPlayer(require("@/assets/sounds/scan-beep.wav"));
  const { source } = useLocalSearchParams<{
    source?: string;
  }>();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(true);
  const [lastScanned, setLastScanned] = useState("");

  function handleBarcodeScanned({ data }: { data: string; type: string }) {
    if (!scanning) return;

    setScanning(false);
    setLastScanned(data);

    player.seekTo(0);
    player.play();

    try {
      const inventory = getInventoryItemByModelNumber(data);

      if (!inventory) {
        showToast(`No inventory item was found for ${data}.`, "error");
        return;
      }

      if (source === "new-sale") {
        setScannedInventoryId(inventory.id);
        router.back();
        return;
      }

      router.replace({
        pathname: "/inventory/[id]",
        params: { id: inventory.id },
      });
    } catch (error) {
      console.error("Barcode lookup failed:", error);

      showToast(
        "Something went wrong while scanning. Please try again.",
        "error",
      );
    }
  }

  if (!permission) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.center}>
        <Camera size={45} color={colors.primary} />

        <Text style={styles.title}>Camera Permission Required</Text>

        <Text style={styles.description}>
          Allow camera access to scan furniture barcodes.
        </Text>

        <Pressable style={styles.primaryButton} onPress={requestPermission}>
          <Text style={styles.primaryButtonText}>Allow Camera</Text>
        </Pressable>

        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>Go Back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <ArrowLeft size={23} color={colors.text} />
        </Pressable>

        <Text style={styles.headerTitle}>Barcode Scanner</Text>

        <View style={{ width: 23 }} />
      </View>

      <View style={styles.cameraContainer}>
        <CameraView
          style={styles.camera}
          facing="back"
          onBarcodeScanned={scanning ? handleBarcodeScanned : undefined}
          barcodeScannerSettings={{
            barcodeTypes: ["code128"],
          }}
        />

        <View pointerEvents="none" style={styles.overlay}>
          <View style={styles.scanFrame}>
            <View style={styles.cornerTopLeft} />
            <View style={styles.cornerTopRight} />
            <View style={styles.cornerBottomLeft} />
            <View style={styles.cornerBottomRight} />
          </View>

          <Text style={styles.scanInstruction}>
            Place the furniture barcode inside this frame
          </Text>
        </View>
      </View>

      <View style={styles.bottomSection}>
        <Search size={25} color={colors.primary} />

        <Text style={styles.bottomTitle}>
          {scanning ? "Ready to Scan" : "Barcode Scanned"}
        </Text>

        <Text style={styles.bottomDescription}>
          {scanning
            ? "Point your camera at a furniture item's Code 128 barcode."
            : `Scanned model number: ${lastScanned}`}
        </Text>

        {!scanning && (
          <Pressable
            style={styles.primaryButton}
            onPress={() => {
              setLastScanned("");
              setScanning(true);
            }}
          >
            <Text style={styles.primaryButtonText}>Scan Again</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    center: {
      flex: 1,
      backgroundColor: colors.background,
      alignItems: "center",
      justifyContent: "center",
      padding: 25,
      gap: 14,
    },
    header: {
      height: 58,
      backgroundColor: colors.surface,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 18,
    },
    headerTitle: {
      fontSize: 17,
      fontWeight: "600",
      color: colors.text,
    },
    cameraContainer: {
      flex: 1,
      overflow: "hidden",
      backgroundColor: colors.overlay,
    },
    camera: {
      flex: 1,
    },
    overlay: {
      ...StyleSheet.absoluteFill,
      alignItems: "center",
      justifyContent: "center",
    },
    scanFrame: {
      width: 290,
      height: 170,
      position: "relative",
    },
    cornerTopLeft: {
      position: "absolute",
      top: 0,
      left: 0,
      width: 35,
      height: 35,
      borderTopWidth: 4,
      borderLeftWidth: 4,
      borderColor: colors.surface,
    },
    cornerTopRight: {
      position: "absolute",
      top: 0,
      right: 0,
      width: 35,
      height: 35,
      borderTopWidth: 4,
      borderRightWidth: 4,
      borderColor: colors.surface,
    },
    cornerBottomLeft: {
      position: "absolute",
      bottom: 0,
      left: 0,
      width: 35,
      height: 35,
      borderBottomWidth: 4,
      borderLeftWidth: 4,
      borderColor: colors.surface,
    },
    cornerBottomRight: {
      position: "absolute",
      bottom: 0,
      right: 0,
      width: 35,
      height: 35,
      borderBottomWidth: 4,
      borderRightWidth: 4,
      borderColor: colors.surface,
    },
    scanInstruction: {
      color: colors.onPrimary,
      fontSize: 13,
      fontWeight: "600",
      marginTop: 30,
      textAlign: "center",
      paddingHorizontal: 25,
    },
    bottomSection: {
      backgroundColor: colors.surface,
      padding: 25,
      alignItems: "center",
      gap: 10,
    },
    bottomTitle: {
      fontSize: 17,
      fontWeight: "600",
      color: colors.text,
    },
    bottomDescription: {
      fontSize: 12,
      color: colors.textSecondary,
      textAlign: "center",
      lineHeight: 19,
    },
    title: {
      fontSize: 18,
      fontWeight: "600",
      color: colors.text,
    },
    description: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: "center",
    },
    primaryButton: {
      backgroundColor: colors.primary,
      paddingHorizontal: 24,
      paddingVertical: 13,
      borderRadius: 8,
      marginTop: 8,
    },
    primaryButtonText: {
      color: colors.onPrimary,
      fontSize: 14,
      fontWeight: "600",
    },
    backText: {
      color: colors.primary,
      fontWeight: "600",
      marginTop: 5,
    },
  });
