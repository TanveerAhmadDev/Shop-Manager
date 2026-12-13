import { StyleSheet, Text, View } from "react-native";
import Barcode from "react-native-barcode-svg";

type BarcodeLabelProps = {
  modelNumber: string;
  productName: string;
};

const PRIMARY = "#171717";

export default function BarcodeLabel({
  modelNumber,
  productName,
}: BarcodeLabelProps) {
  return (
    <View style={styles.label}>
      <Text style={styles.productName} numberOfLines={1}>
        {productName}
      </Text>

      <Barcode
        value={modelNumber}
        format="CODE128"
        height={38}
        maxWidth={140}
        singleBarWidth={2}
        lineColor="#000000"
        backgroundColor="#FFFFFF"
      />

      <Text style={styles.modelNumber}>{modelNumber}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    width: 160,
    minHeight: 115,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E5E5",
    borderRadius: 8,
    padding: 8,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  productName: {
    width: "100%",
    fontSize: 11,
    fontWeight: "600",
    color: "#171717",
    textAlign: "center",
    marginBottom: 5,
  },
  modelNumber: {
    fontSize: 10,
    fontWeight: "600",
    color: PRIMARY,
    letterSpacing: 1,
    marginTop: 4,
  },
});
