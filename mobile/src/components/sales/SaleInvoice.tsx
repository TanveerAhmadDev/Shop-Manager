import { StyleSheet, Text, View } from "react-native";

import type { CompleteSaleDetails } from "@/services/sale-details-local";
import { useMemo } from "react";

type ShopInfo = {
  shop_name: string;
  owner_name?: string | null;
  phone?: string | null;
  address?: string | null;
};

type SaleInvoiceProps = {
  details: CompleteSaleDetails;
  shop: ShopInfo;
};

// The invoice is "paper", so it keeps its own light colours in dark mode too.
const PRIMARY = "#171717";
const GREEN = "#15803D";
const RED = "#B91C1C";

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Cash",
  bank_transfer: "Bank Transfer",
  easypaisa: "Easypaisa",
  jazzcash: "JazzCash",
};

/** Whole rupees when there are no paisa, otherwise two decimals. */
function formatAmount(paisa: number): string {
  const rupees = Number(paisa || 0) / 100;
  const hasFraction = Math.round(rupees * 100) % 100 !== 0;

  return `Rs. ${rupees.toLocaleString("en-PK", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(date: string): string {
  if (!date) return "-";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return date;
  }

  return parsedDate.toLocaleString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// "bank_transfer" -> "Bank Transfer" for methods not in the list above
function formatMethod(method: string | null | undefined): string {
  if (!method) return "Payment";

  return (
    PAYMENT_METHOD_LABELS[method] ??
    method.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

export default function SaleInvoice({ details, shop }: SaleInvoiceProps) {
  const { sale, items, payments } = details;

  const groupedItems = useMemo(() => {
    const groups = new Map<string, typeof items>();

    items.forEach((item) => {
      const key = `${item.product_name}-${item.unit_sale_price_paisa}`;

      const existing = groups.get(key) || [];
      existing.push(item);

      groups.set(key, existing);
    });

    return Array.from(groups.values()).map((group) => {
      const firstItem = group[0];

      return {
        ...firstItem,
        quantity: group.reduce(
          (total, item) => total + Number(item.quantity || 0),
          0,
        ),
        modelNumbers: group.map((item) => item.model_number).filter(Boolean),
        lineTotal: group.reduce(
          (total, item) => total + item.unit_sale_price_paisa * item.quantity,
          0,
        ),
      };
    });
  }, [items]);

  const discount = Number(sale.discount_paisa || 0);
  const tax = Number(sale.tax_paisa || 0);
  const paid = Number(sale.paid_amount_paisa || 0);
  const remaining = Number(sale.remaining_balance_paisa || 0);

  // Completed return information.
  const returnedSaleAmount = Number(sale.returned_sale_amount_paisa || 0);
  const returnedDiscount = Number(sale.returned_discount_paisa || 0);

  const hasCompletedReturn = returnedSaleAmount > 0;

  const netReturnedValue = Math.max(0, returnedSaleAmount - returnedDiscount);

  // Same adjusted subtotal calculation used by the backend.
  // Tax is intentionally excluded because returned tax is not separately stored.
  const adjustedSubtotal =
    Number(sale.subtotal_paisa || 0) -
    returnedSaleAmount -
    discount +
    returnedDiscount;

  const returnStatus =
    sale.return_status === "fully_returned"
      ? "FULLY RETURNED"
      : "PARTIALLY RETURNED";

  const status =
    remaining <= 0
      ? { label: "PAID", background: "#F0FDF4", color: GREEN }
      : paid > 0
        ? { label: "PARTIALLY PAID", background: "#FFFBEB", color: "#B54708" }
        : { label: "UNPAID", background: "#FEF2F2", color: RED };

  return (
    <View style={styles.invoice}>
      {/* Shop Header */}
      <View style={styles.shopHeader}>
        <Text style={styles.shopName}>{shop.shop_name}</Text>

        {shop.owner_name ? (
          <Text style={styles.shopDetail}>Owner: {shop.owner_name}</Text>
        ) : null}

        {shop.phone ? (
          <Text style={styles.shopDetail}>Phone: {shop.phone}</Text>
        ) : null}

        {shop.address ? (
          <Text style={styles.shopDetail}>{shop.address}</Text>
        ) : null}
      </View>

      <View style={styles.divider} />

      {/* Invoice heading */}
      <Text style={styles.invoiceTitle}>SALE INVOICE</Text>

      <View
        style={[styles.statusBadge, { backgroundColor: status.background }]}
      >
        <Text style={[styles.statusText, { color: status.color }]}>
          {status.label}
        </Text>
      </View>

      <View style={styles.infoRow}>
        <Text style={styles.label}>Invoice Number</Text>
        <Text style={styles.value}>{sale.sale_number}</Text>
      </View>

      {sale.local_sale_number && sale.local_sale_number !== sale.sale_number ? (
        <View style={styles.infoRow}>
          <Text style={styles.label}>Offline Reference</Text>
          <Text style={styles.value}>{sale.local_sale_number}</Text>
        </View>
      ) : null}

      <View style={styles.infoRow}>
        <Text style={styles.label}>Date</Text>
        <Text style={styles.value}>{formatDate(sale.sale_date)}</Text>
      </View>

      <View style={styles.divider} />

      {/* Customer */}
      <Text style={styles.sectionTitle}>BILL TO</Text>

      <Text style={styles.customerName}>
        {sale.customer_name || "Walk-in Customer"}
      </Text>

      {sale.customer_phone ? (
        <Text style={styles.customerDetail}>{sale.customer_phone}</Text>
      ) : null}

      {sale.customer_address ? (
        <Text style={styles.customerDetail}>{sale.customer_address}</Text>
      ) : null}

      <View style={styles.divider} />

      {/* Items */}
      <Text style={styles.sectionTitle}>ITEM DETAILS</Text>

      <View style={styles.tableHeader}>
        <Text style={[styles.tableHeading, styles.productColumn]}>Product</Text>
        <Text style={[styles.tableHeading, styles.quantityColumn]}>Qty</Text>
        <Text style={[styles.tableHeading, styles.priceColumn]}>
          Unit Price
        </Text>
        <Text style={[styles.tableHeading, styles.amountColumn]}>Total</Text>
      </View>

      {groupedItems.map((item) => (
        <View key={item.id} style={styles.itemRow}>
          <View style={styles.itemProduct}>
            <Text style={styles.itemName}>{item.product_name}</Text>

            <Text style={styles.itemModel}>
              Models: {item.modelNumbers.join(", ") || "-"}
            </Text>
          </View>

          <Text style={styles.itemQuantity}>{item.quantity}</Text>

          <Text style={styles.itemPrice} numberOfLines={1} adjustsFontSizeToFit>
            {formatAmount(item.unit_sale_price_paisa)}
          </Text>

          <Text style={styles.itemTotal} numberOfLines={1} adjustsFontSizeToFit>
            {formatAmount(item.lineTotal)}
          </Text>
        </View>
      ))}

      {/* Bill summary: discount and tax only appear when they are used */}
      <View style={styles.totalsBox}>
        <SummaryRow
          label="Subtotal"
          value={formatAmount(sale.subtotal_paisa)}
        />

        {discount > 0 ? (
          <SummaryRow
            label="Discount"
            value={`- ${formatAmount(discount)}`}
            color={GREEN}
          />
        ) : null}

        {tax > 0 ? <SummaryRow label="Tax" value={formatAmount(tax)} /> : null}

        <View style={styles.thinDivider} />

        <SummaryRow
          label="Total Amount"
          value={formatAmount(sale.total_amount_paisa)}
          bold
          large
        />

        <SummaryRow label="Paid Amount" value={formatAmount(paid)} />

        <SummaryRow
          label="Remaining Balance"
          value={formatAmount(remaining)}
          bold
          color={remaining > 0 ? RED : GREEN}
        />
      </View>
      {/* Return Summary */}
      {hasCompletedReturn ? (
        <>
          <View style={styles.divider} />

          <View style={styles.returnSummaryBox}>
            <View style={styles.returnHeader}>
              <Text style={styles.returnTitle}>RETURN SUMMARY</Text>

              <Text style={styles.returnBadge}>{returnStatus}</Text>
            </View>

            <Text style={styles.returnItemCount}>
              {sale.returned_item_count} of {sale.total_item_count} items
              returned
            </Text>

            <SummaryRow
              label="Returned Selling Amount"
              value={formatAmount(returnedSaleAmount)}
            />

            <SummaryRow
              label="Returned Discount"
              value={formatAmount(returnedDiscount)}
              color={GREEN}
            />

            <View style={styles.thinDivider} />

            <SummaryRow
              label="Net Returned Value"
              value={formatAmount(netReturnedValue)}
              bold
            />

            <SummaryRow
              label="Original Subtotal"
              value={formatAmount(sale.subtotal_paisa)}
            />

            <SummaryRow
              label="Adjusted Subtotal (Before Tax)"
              value={formatAmount(adjustedSubtotal)}
              bold
              large
              color={GREEN}
            />
          </View>
        </>
      ) : null}

      {/* Payments */}

      {payments.length > 0 ? (
        <>
          <View style={styles.divider} />

          <Text style={styles.sectionTitle}>PAYMENTS RECEIVED</Text>

          {payments.map((payment) => (
            <View key={payment.id} style={styles.paymentRow}>
              <View>
                <Text style={styles.paymentMethod}>
                  {formatMethod(payment.payment_method)}
                </Text>

                <Text style={styles.paymentDate}>
                  {payment.payment_date
                    ? formatDate(payment.payment_date)
                    : "-"}
                </Text>
              </View>

              <Text style={styles.paymentAmount}>
                {formatAmount(payment.amount_paisa)}
              </Text>
            </View>
          ))}
        </>
      ) : null}

      {/* Notes (also holds the warranty details saved with the sale) */}
      {sale.notes ? (
        <>
          <View style={styles.divider} />

          <Text style={styles.sectionTitle}>NOTES &amp; WARRANTY</Text>
          <Text style={styles.customerDetail}>{sale.notes}</Text>
        </>
      ) : null}

      <View style={styles.divider} />

      {/* Footer */}
      <View style={styles.footer}>
        <Text style={styles.footerTitle}>Thank You!</Text>
        <Text style={styles.footerText}>Thank you for shopping with us.</Text>
        <Text style={styles.footerText}>
          Please keep this invoice for your records.
        </Text>
      </View>
    </View>
  );
}

function SummaryRow({
  label,
  value,
  bold = false,
  large = false,
  color,
}: {
  label: string;
  value: string;
  bold?: boolean;
  large?: boolean;
  color?: string;
}) {
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.label, bold && styles.bold, large && styles.large]}>
        {label}
      </Text>

      <Text
        style={[
          styles.value,
          bold && styles.bold,
          large && styles.large,
          color ? { color } : null,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  /* Return Summary */
  returnSummaryBox: {
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FED7AA",
    borderRadius: 8,
    padding: 14,
    marginTop: 14,
  },
  returnHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 6,
  },
  returnTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: PRIMARY,
    letterSpacing: 0.5,
  },
  returnBadge: {
    fontSize: 9,
    fontWeight: "700",
    color: "#9A3412",
    backgroundColor: "#FFEDD5",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
  },
  returnItemCount: {
    fontSize: 10,
    color: "#737373",
    marginBottom: 10,
  },
  invoice: {
    backgroundColor: "#FFFFFF",
    padding: 20,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E5E5E5",
  },

  /* Header */
  shopHeader: { alignItems: "center", marginBottom: 12 },
  shopName: {
    fontSize: 23,
    fontWeight: "700",
    color: PRIMARY,
    textAlign: "center",
  },
  shopDetail: {
    fontSize: 12,
    color: "#737373",
    marginTop: 4,
    textAlign: "center",
  },
  invoiceTitle: {
    fontSize: 19,
    fontWeight: "700",
    color: "#0A0A0A",
    textAlign: "center",
    marginTop: 12,
    marginBottom: 8,
  },
  statusBadge: {
    alignSelf: "center",
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 14,
  },
  statusText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6 },

  /* Common */
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: PRIMARY,
    marginBottom: 12,
    letterSpacing: 0.5,
  },
  divider: { height: 1, backgroundColor: "#E5E5E5", marginVertical: 14 },
  thinDivider: { height: 1, backgroundColor: "#D4D4D4", marginVertical: 8 },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    marginVertical: 4,
  },
  label: { fontSize: 12, color: "#737373" },
  value: {
    fontSize: 12,
    color: "#0A0A0A",
    fontWeight: "600",
    textAlign: "right",
  },
  bold: { fontWeight: "700", color: "#0A0A0A" },
  large: { fontSize: 14 },

  /* Customer */
  customerName: { fontSize: 14, fontWeight: "600", color: "#0A0A0A" },
  customerDetail: {
    fontSize: 12,
    color: "#404040",
    marginTop: 4,
    lineHeight: 18,
  },

  /* Items table */
  tableHeader: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F5F5F5",
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 6,
  },
  tableHeading: { fontSize: 10, fontWeight: "600", color: "#404040" },
  productColumn: { flex: 1 },
  quantityColumn: { width: 30, textAlign: "center" },
  priceColumn: { width: 75, textAlign: "right" },
  amountColumn: { width: 80, textAlign: "right" },

  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#F5F5F5",
  },
  itemProduct: { flex: 1, paddingRight: 5 },
  itemName: { fontSize: 11, fontWeight: "600", color: "#0A0A0A" },
  itemModel: { fontSize: 9, color: "#737373", marginTop: 5, lineHeight: 14 },
  itemQuantity: {
    width: 30,
    fontSize: 11,
    color: "#404040",
    textAlign: "center",
  },
  itemPrice: {
    width: 75,
    fontSize: 10,
    color: "#404040",
    textAlign: "right",
  },
  itemTotal: {
    width: 80,
    fontSize: 10,
    fontWeight: "600",
    color: "#0A0A0A",
    textAlign: "right",
  },

  /* Totals */
  totalsBox: {
    backgroundColor: "#FAFAFA",
    borderRadius: 8,
    padding: 14,
    marginTop: 14,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 5,
  },

  /* Payments */
  paymentRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  paymentMethod: { fontSize: 12, fontWeight: "600", color: "#404040" },
  paymentDate: { fontSize: 10, color: "#737373", marginTop: 3 },
  paymentAmount: { fontSize: 12, fontWeight: "600", color: GREEN },

  /* Footer */
  footer: { alignItems: "center", paddingVertical: 10 },
  footerTitle: { fontSize: 17, fontWeight: "700", color: PRIMARY },
  footerText: {
    fontSize: 11,
    color: "#737373",
    marginTop: 4,
    textAlign: "center",
  },
});
