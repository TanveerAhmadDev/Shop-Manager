import type { CompleteSaleDetails } from "@/services/sale-details-local";

type ShopInfo = {
  shop_name: string;
  owner_name?: string | null;
  phone?: string | null;
  address?: string | null;
};

const PRIMARY = "#171717";

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatAmount(paisa: number): string {
  return `Rs. ${(Number(paisa || 0) / 100).toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(date: string): string {
  if (!date) return "-";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return escapeHtml(date);
  }

  return parsedDate.toLocaleString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function buildSaleInvoiceHtml(
  details: CompleteSaleDetails,
  shop: ShopInfo,
): string {
  const { sale, items, payments } = details;

  // Completed return information.
  const returnedSaleAmount = Number(sale.returned_sale_amount_paisa || 0);

  const returnedDiscount = Number(sale.returned_discount_paisa || 0);

  const hasCompletedReturn = returnedSaleAmount > 0;

  const netReturnedValue = Math.max(0, returnedSaleAmount - returnedDiscount);

  // Backend-aligned adjusted subtotal, excluding tax.
  const adjustedSubtotal =
    Number(sale.subtotal_paisa || 0) -
    returnedSaleAmount -
    Number(sale.discount_paisa || 0) +
    returnedDiscount;

  const returnStatus =
    sale.return_status === "fully_returned"
      ? "FULLY RETURNED"
      : "PARTIALLY RETURNED";

  // Group identical products with the same selling price
  const groupedItems = new Map<string, typeof items>();

  items.forEach((item) => {
    const key = `${item.product_name}-${item.unit_sale_price_paisa}`;

    const existing = groupedItems.get(key) || [];
    existing.push(item);

    groupedItems.set(key, existing);
  });

  const itemRows = Array.from(groupedItems.values())
    .map((group) => {
      const item = group[0];

      const quantity = group.reduce(
        (total, unit) => total + Number(unit.quantity || 0),
        0,
      );

      const modelNumbers = group
        .map((unit) => unit.model_number)
        .filter(Boolean)
        .join(", ");

      const lineTotal = group.reduce(
        (total, unit) => total + unit.unit_sale_price_paisa * unit.quantity,
        0,
      );

      return `
        <tr>
          <td>
            <strong>${escapeHtml(item.product_name)}</strong>
          </td>

          <td>
            <div class="model">
              ${escapeHtml(modelNumbers || "-")}
            </div>
          </td>

          <td class="center">${quantity}</td>

          <td class="right">
            ${formatAmount(item.unit_sale_price_paisa)}
          </td>

          <td class="right">
            ${formatAmount(lineTotal)}
          </td>
        </tr>
      `;
    })
    .join("");

  const paymentRows = payments
    .map(
      (payment) => `
        <tr>
          <td>
            <strong>${escapeHtml(
              (payment.payment_method || "Payment").toUpperCase(),
            )}</strong>
            <div class="model">
              ${escapeHtml(
                payment.payment_date ? formatDate(payment.payment_date) : "-",
              )}
            </div>
            ${
              payment.reference_number
                ? `<div class="model">Ref: ${escapeHtml(payment.reference_number)}</div>`
                : ""
            }
          </td>
          <td class="right payment-amount">
            ${formatAmount(payment.amount_paisa)}
          </td>
        </tr>
      `,
    )
    .join("");

  const offlineReference =
    sale.local_sale_number && sale.local_sale_number !== sale.sale_number
      ? `
        <div class="info-row">
          <span>Offline Reference</span>
          <strong>${escapeHtml(sale.local_sale_number)}</strong>
        </div>
      `
      : "";

  const returnSummaryHtml = hasCompletedReturn
    ? `
      <div class="divider"></div>

      <h3 class="section-title">RETURN SUMMARY</h3>

      <div class="return-summary">

        <div class="return-header">
          <strong>${returnStatus}</strong>
          <span>
            ${Number(sale.returned_item_count || 0)}
            of
            ${Number(sale.total_item_count || 0)}
            items returned
          </span>
        </div>

        <div class="summary-row">
          <span class="summary-label">Returned Selling Amount</span>
          <span class="summary-value">
            ${formatAmount(returnedSaleAmount)}
          </span>
        </div>

        <div class="summary-row">
          <span class="summary-label">Returned Discount</span>
          <span class="summary-value return-positive">
            ${formatAmount(returnedDiscount)}
          </span>
        </div>

        <div class="return-divider"></div>

        <div class="summary-row">
          <strong>Net Returned Value</strong>
          <strong>${formatAmount(netReturnedValue)}</strong>
        </div>

        <div class="summary-row">
          <span class="summary-label">Original Subtotal</span>
          <span class="summary-value">
            ${formatAmount(sale.subtotal_paisa)}
          </span>
        </div>

        <div class="summary-row adjusted-subtotal">
          <strong>Adjusted Subtotal (Before Tax)</strong>
          <strong>${formatAmount(adjustedSubtotal)}</strong>
        </div>

      </div>
    `
    : "";

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />

        <title>Invoice ${escapeHtml(sale.sale_number)}</title>

        <style>
          * {
            box-sizing: border-box;
          }
            @page {
  size: A4;
  margin: 14mm;
}

          body {
            margin: 0;
            padding: 24px;
            background: #ffffff;
            color: #0A0A0A;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 12px;
          }

          .invoice {
            width: 100%;
            max-width: 800px;
            margin: 0 auto;
          }

          .shop-header {
            text-align: center;
            padding-bottom: 18px;
          }

          .shop-name {
            margin: 0 0 8px;
            color: ${PRIMARY};
            font-size: 27px;
            font-weight: 800;
          }

          .shop-detail {
            margin: 4px 0;
            color: #737373;
            font-size: 12px;
          }

          .divider {
            height: 1px;
            margin: 15px 0;
            background: #E5E5E5;
          }

          .invoice-title {
            margin: 18px 0;
            text-align: center;
            font-size: 21px;
            font-weight: 800;
            letter-spacing: 1px;
          }

          .info-row {
            display: flex;
            justify-content: space-between;
            gap: 15px;
            margin: 7px 0;
          }

          .info-row span {
            color: #737373;
          }

          .info-row strong {
            text-align: right;
            overflow-wrap: anywhere;
          }

          .section-title {
            margin: 0 0 12px;
            color: ${PRIMARY};
            font-size: 12px;
            font-weight: 800;
            letter-spacing: 0.5px;
          }

          .customer-name {
            margin-bottom: 5px;
            font-size: 15px;
            font-weight: 700;
          }

          .customer-detail {
            margin: 4px 0;
            color: #404040;
            line-height: 1.5;
          }

          table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
          }

          thead {
            display: table-header-group;
          }

          th {
            padding: 11px 8px;
            background: #F5F5F5;
            color: #404040;
            font-size: 11px;
            text-align: left;
          }

          td {
            padding: 12px 8px;
            border-bottom: 1px solid #E5E5E5;
            vertical-align: top;
            overflow-wrap: anywhere;
          }

          th:nth-child(1) {
  width: 23%;
}

th:nth-child(2) {
  width: 29%;
}

th:nth-child(3) {
  width: 9%;
}

th:nth-child(4) {
  width: 19%;
}

th:nth-child(5) {
  width: 20%;
}

          .model {
            margin-top: 5px;
            color: #737373;
            font-size: 10px;
          }

          .center {
            text-align: center;
          }

          .right {
            text-align: right;
          }

          .summary {
            width: 100%;
            max-width: 360px;
            margin-left: auto;
          }

          .summary-row {
            display: flex;
            justify-content: space-between;
            gap: 15px;
            padding: 7px 0;
          }

          .summary-label {
            color: #737373;
          }

          .summary-value {
            font-weight: 600;
            text-align: right;
          }

          .grand-total {
            margin-top: 5px;
            padding: 12px 10px;
            background: #F5F5F5;
            border-radius: 5px;
            color: ${PRIMARY};
            font-size: 15px;
            font-weight: 800;
          }

          .remaining {
            color: #B91C1C;
            font-weight: 800;
          }

          .payment-amount {
            color: #15803D;
            font-weight: 700;
          }

          .notes {
            color: #404040;
            line-height: 1.6;
            white-space: pre-wrap;
          }

          .footer {
            margin-top: 25px;
            padding-top: 18px;
            border-top: 1px solid #E5E5E5;
            text-align: center;
          }

          .footer-title {
            margin-bottom: 7px;
            color: ${PRIMARY};
            font-size: 19px;
            font-weight: 800;
          }

          .footer-text {
            margin: 5px 0;
            color: #737373;
            font-size: 11px;
          }

          tr {
            page-break-inside: avoid;
          }

          @media print {
            body {
              padding: 0;
            }

            .invoice {
              max-width: none;
            }
          }

                    /* Return Summary */
          .return-summary {
            background: #FFF7ED;
            border: 1px solid #FED7AA;
            border-radius: 6px;
            padding: 14px;
            margin-top: 12px;
          }

          .return-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            flex-wrap: wrap;
            gap: 8px;
            margin-bottom: 12px;
            color: #9A3412;
            font-size: 11px;
          }

          .return-header span {
            color: #737373;
            font-size: 10px;
          }

          .return-divider {
            height: 1px;
            background: #FED7AA;
            margin: 8px 0;
          }

          .return-positive {
            color: #15803D;
          }

          .adjusted-subtotal {
            margin-top: 5px;
            padding: 10px;
            background: #FFFFFF;
            border-radius: 4px;
            color: #15803D;
          }
        </style>
      </head>

      <body>
        <div class="invoice">

          <!-- Shop Header -->
          <div class="shop-header">
            <h1 class="shop-name">${escapeHtml(shop.shop_name)}</h1>

            ${
              shop.owner_name
                ? `<p class="shop-detail">Owner: ${escapeHtml(shop.owner_name)}</p>`
                : ""
            }

            ${
              shop.phone
                ? `<p class="shop-detail">Phone: ${escapeHtml(shop.phone)}</p>`
                : ""
            }

            ${
              shop.address
                ? `<p class="shop-detail">${escapeHtml(shop.address)}</p>`
                : ""
            }
          </div>

          <div class="divider"></div>

          <!-- Invoice Information -->
          <h2 class="invoice-title">SALE INVOICE</h2>

          <div class="info-row">
            <span>Invoice Number</span>
            <strong>${escapeHtml(sale.sale_number)}</strong>
          </div>

          ${offlineReference}


          

          <div class="info-row">
            <span>Date</span>
            <strong>${escapeHtml(formatDate(sale.sale_date))}</strong>
          </div>

          <div class="divider"></div>

          <!-- Customer -->
          <h3 class="section-title">BILL TO</h3>

          <div class="customer-name">
            ${escapeHtml(sale.customer_name || "Walk-in Customer")}
          </div>

          ${
            sale.customer_phone
              ? `<p class="customer-detail">Phone: ${escapeHtml(sale.customer_phone)}</p>`
              : ""
          }

          ${
            sale.customer_address
              ? `<p class="customer-detail">${escapeHtml(sale.customer_address)}</p>`
              : ""
          }

          <div class="divider"></div>

          <!-- Furniture Items -->
          <h3 class="section-title">ITEM DETAILS</h3>

          <table>
            <thead>
  <tr>
    <th>Product</th>
    <th>Model Numbers</th>
    <th class="center">Qty</th>
    <th class="right">Unit Price</th>
    <th class="right">Amount</th>
  </tr>
</thead>

            <tbody>
              ${itemRows || `<tr><td colspan="5">No items found</td></tr>`}
            </tbody>
          </table>

          <div class="divider"></div>

          <!-- Bill Summary -->
          <h3 class="section-title">BILL SUMMARY</h3>

          <div class="summary">
            <div class="summary-row">
              <span class="summary-label">Subtotal</span>
              <span class="summary-value">${formatAmount(sale.subtotal_paisa)}</span>
            </div>

            <div class="summary-row">
              <span class="summary-label">Discount</span>
              <span class="summary-value">${formatAmount(sale.discount_paisa)}</span>
            </div>

            <div class="summary-row">
              <span class="summary-label">Tax</span>
              <span class="summary-value">${formatAmount(sale.tax_paisa)}</span>
            </div>

            <div class="summary-row grand-total">
              <span>Total Amount</span>
              <span>${formatAmount(sale.total_amount_paisa)}</span>
            </div>

            <div class="summary-row">
              <span class="summary-label">Paid Amount</span>
              <span class="summary-value">${formatAmount(sale.paid_amount_paisa)}</span>
            </div>

            <div class="summary-row">
              <span class="summary-label">Remaining Balance</span>
              <span class="summary-value remaining">
                ${formatAmount(sale.remaining_balance_paisa)}
              </span>
            </div>
          </div>


          ${returnSummaryHtml}


          ${
            payments.length > 0
              ? `
                <div class="divider"></div>

                <h3 class="section-title">PAYMENTS RECEIVED</h3>

                <table>
                  <thead>
                    <tr>
                      <th>Payment Details</th>
                      <th class="right">Amount</th>
                    </tr>
                  </thead>

                  <tbody>
                    ${paymentRows}
                  </tbody>
                </table>
              `
              : ""
          }

          ${
            sale.notes
              ? `
                <div class="divider"></div>
                <h3 class="section-title">NOTES</h3>
                <p class="notes">${escapeHtml(sale.notes)}</p>
              `
              : ""
          }

          <!-- Footer -->
          <div class="footer">
            <div class="footer-title">Thank You!</div>
            <p class="footer-text">Thank you for shopping with us.</p>
            <p class="footer-text">
              Please keep this invoice for your records.
            </p>
          </div>

        </div>
      </body>
    </html>
  `;
}
