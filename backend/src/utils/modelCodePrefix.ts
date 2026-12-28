const MAX_LENGTH = 10;
const FALLBACK = "SHOP";

// Barcodes and model numbers only allow A-Z and 0-9.
export function cleanModelCodePrefix(value: string | null | undefined): string {
  const cleaned = (value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, MAX_LENGTH);

  return cleaned || FALLBACK;
}

// "Al Noor Furniture" -> "ANF", "Decor" -> "DEC".
export function generateModelCodePrefix(shopName: string): string {
  const words = shopName
    .toUpperCase()
    .split(/[\s-]+/)
    .map((word) => word.replace(/[^A-Z0-9]/g, ""))
    .filter(Boolean);

  return cleanModelCodePrefix(
    words.length === 1
      ? words[0].slice(0, 3)
      : words.map((word) => word[0]).join(""),
  );
}
