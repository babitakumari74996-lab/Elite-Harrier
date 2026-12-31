import path from "node:path";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";
import Order from "../models/Order.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONT_REGULAR = path.join(__dirname, "..", "assets", "fonts", "NotoSans-Regular.ttf");
const FONT_BOLD = path.join(__dirname, "..", "assets", "fonts", "NotoSans-Bold.ttf");

const SHOP = {
  name: "K2 Ladies Designer",
  tagline: "Bridal blouses · Aari & Maggam work · Occasion wear",
  addressLines: [
    "86-2/476A, Venkatasamy Road",
    "Annapoorna Layout, New Siddhapudur",
    "Coimbatore, Tamil Nadu 641044, India",
  ],
  phone: "+91 97900 94017",
  email: "support@k2ladiesdesigner.com",
  website: "k2ladiesdesigner.com",
};

const COLORS = {
  ink: "#1a1a1a",
  muted: "#6b6b6b",
  gold: "#c9a45c",
  goldText: "#8d6a2a",
  goldSoft: "#faf5ea",
  surface: "#faf8f4",
  line: "#e4ded4",
  white: "#ffffff",
};

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function formatINR(value) {
  const amount = Number(value) || 0;
  const hasPaise = Math.abs(amount % 1) > 0.0001;
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  }).format(amount);
  return `₹${formatted}`;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function titleCase(value) {
  return String(value || "")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function paymentMethodLabel(order) {
  return order.paymentMethod === "online" ? "Pay Online (Razorpay)" : "Cash on Delivery";
}

function paymentStatusLabel(order) {
  if (order.paymentStatus === "paid") return "Paid";
  if (order.paymentStatus === "failed") return "Failed";
  if (order.paymentStatus === "refunded") return "Refunded";
  return order.paymentMethod === "cod" ? "Pay on delivery" : "Payment pending";
}

function safeFilenamePart(value) {
  return (
    String(value || "")
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "order"
  );
}

/**
 * Allocates the order-level discount and shipping to each item in proportion
 * to its value. The last item receives any rounding remainder so the item
 * invoices always add up to the exact order total.
 */
function getItemInvoice(order, itemIndex) {
  const items = order.items || [];
  const subtotal = round2(order.subtotal);
  const discount = round2(order.discount || 0);
  const shipping = round2(order.shippingFee || 0);

  const shares = items.map((item, idx) => {
    const lineTotal = round2(item.price * item.qty);
    const ratio = subtotal > 0 ? lineTotal / subtotal : 0;
    return {
      lineTotal,
      discountShare: round2(discount * ratio),
      shippingShare: round2(shipping * ratio),
    };
  });

  if (shares.length > 0) {
    const last = shares.length - 1;
    const prior = shares.slice(0, last);
    shares[last].discountShare = round2(
      discount - prior.reduce((sum, share) => sum + share.discountShare, 0),
    );
    shares[last].shippingShare = round2(
      shipping - prior.reduce((sum, share) => sum + share.shippingShare, 0),
    );
  }

  const item = items[itemIndex];
  const share = shares[itemIndex];
  return {
    item,
    lineTotal: share.lineTotal,
    discountShare: share.discountShare,
    shippingShare: share.shippingShare,
    invoiceTotal: round2(share.lineTotal - share.discountShare + share.shippingShare),
    subtotal,
    discount,
    shipping,
    orderTotal: round2(order.total),
    itemCount: items.reduce((sum, entry) => sum + entry.qty, 0),
  };
}

function buildInvoicePdf(order, itemIndex, customerEmail) {
  const invoice = getItemInvoice(order, itemIndex);
  const invoiceNumber = `INV-${order.orderNumber}-${String(itemIndex + 1).padStart(2, "0")}`;
  const address = order.shippingAddress || {};

  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 50, bottom: 60, left: 50, right: 50 },
    bufferPages: true,
    info: {
      Title: `${invoiceNumber} — ${SHOP.name}`,
      Author: SHOP.name,
      Subject: `Invoice for ${invoice.item.name}`,
      Creator: SHOP.name,
    },
  });

  doc.registerFont("Regular", FONT_REGULAR);
  doc.registerFont("Bold", FONT_BOLD);

  const chunks = [];
  const finished = new Promise((resolve, reject) => {
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const left = 50;
  const right = doc.page.width - 50;
  const contentWidth = right - left;

  // Top accent rule
  doc.rect(left, 48, contentWidth, 3).fill(COLORS.gold);

  // Brand block (left)
  doc
    .fillColor(COLORS.ink)
    .font("Bold")
    .fontSize(21)
    .text(SHOP.name.toUpperCase(), left, 66, { characterSpacing: 2.2 });
  doc
    .fillColor(COLORS.muted)
    .font("Regular")
    .fontSize(8.2)
    .text(SHOP.tagline, left, 96, { characterSpacing: 0.3 });

  // Invoice heading (right)
  doc
    .fillColor(COLORS.gold)
    .font("Bold")
    .fontSize(24)
    .text("INVOICE", left, 64, { width: contentWidth, align: "right", characterSpacing: 3 });
  doc
    .fillColor(COLORS.ink)
    .font("Bold")
    .fontSize(9)
    .text(invoiceNumber, left, 97, { width: contentWidth, align: "right" });
  doc
    .fillColor(COLORS.muted)
    .font("Regular")
    .fontSize(8.2)
    .text(`Date: ${formatDate(order.createdAt)}`, left, 111, {
      width: contentWidth,
      align: "right",
    });

  // Shop contact block
  const contactText = [
    ...SHOP.addressLines,
    `${SHOP.phone}  ·  ${SHOP.email}  ·  ${SHOP.website}`,
  ].join("\n");
  const contactWidth = contentWidth * 0.62;
  const contactOptions = { width: contactWidth, lineGap: 1.6 };
  doc.fillColor(COLORS.muted).font("Regular").fontSize(8).lineGap(1.6);
  const contactHeight = doc.heightOfString(contactText, contactOptions);
  doc.text(contactText, left, 124, contactOptions);

  let dividerY = Math.max(158, 124 + contactHeight + 14);
  doc
    .moveTo(left, dividerY)
    .lineTo(right, dividerY)
    .lineWidth(0.6)
    .strokeColor(COLORS.line)
    .stroke();

  // Two-column info: billed-to (left) and order details (right)
  const colGap = 26;
  const colWidth = (contentWidth - colGap) / 2;
  const rightColX = left + colWidth + colGap;
  const infoTop = dividerY + 16;

  doc
    .fillColor(COLORS.goldText)
    .font("Bold")
    .fontSize(7.4)
    .text("BILL TO / SHIP TO", left, infoTop, { characterSpacing: 1.1 });
  doc
    .fillColor(COLORS.goldText)
    .font("Bold")
    .fontSize(7.4)
    .text("ORDER DETAILS", rightColX, infoTop, { characterSpacing: 1.1 });

  let leftY = infoTop + 16;
  doc
    .fillColor(COLORS.ink)
    .font("Bold")
    .fontSize(10.5)
    .text(address.fullName || "", left, leftY, { width: colWidth });
  leftY += doc.heightOfString(address.fullName || " ", { width: colWidth }) + 4;

  const addressLines = [
    address.line1,
    address.line2,
    address.city,
    address.state,
    address.pincode,
    address.country,
  ].filter(Boolean);
  const addressText = addressLines.join(", ");
  const addressOptions = { width: colWidth, lineGap: 2 };
  doc.fillColor(COLORS.muted).font("Regular").fontSize(8.6).lineGap(2);
  const addressHeight = doc.heightOfString(addressText || " ", addressOptions);
  doc.text(addressText, left, leftY, addressOptions);
  leftY += addressHeight + 7;

  doc.fillColor(COLORS.muted).font("Regular").fontSize(8.4);
  doc.text(`Phone: ${address.phone || "—"}`, left, leftY, { width: colWidth });
  leftY += 12.5;
  if (customerEmail) {
    doc.text(`Email: ${customerEmail}`, left, leftY, { width: colWidth });
    leftY += 12.5;
  }

  let rightY = infoTop + 16;
  const detailRows = [
    ["Order number", order.orderNumber, true],
    ["Order status", titleCase(order.status), false],
    ["Payment method", paymentMethodLabel(order), false],
    ["Payment status", paymentStatusLabel(order), false],
  ];
  if (order.couponCode) detailRows.push(["Coupon", order.couponCode, false]);
  if (order.razorpayPaymentId) detailRows.push(["Payment ID", order.razorpayPaymentId, false]);

  for (const [label, value, strong] of detailRows) {
    doc
      .fillColor(COLORS.muted)
      .font("Regular")
      .fontSize(8.4)
      .text(label, rightColX, rightY, { width: 90 });
    doc
      .fillColor(COLORS.ink)
      .font(strong ? "Bold" : "Regular")
      .fontSize(8.4)
      .text(String(value), rightColX + 92, rightY, {
        width: colWidth - 92,
        align: "right",
      });
    rightY += 14;
  }

  const infoBottom = Math.max(leftY, rightY) + 6;

  // Full-width items table
  const tableY = infoBottom + 14;
  doc.rect(left, tableY, contentWidth, 24).fill(COLORS.goldSoft);

  const itemX = left + 10;
  const itemWidth = contentWidth - 20;
  const qtyRight = left + 150;
  const unitRight = left + 280;
  const amountRight = right - 10;
  const headerY = tableY + 8;

  doc.fillColor(COLORS.ink).font("Bold").fontSize(7.2);
  doc.text("ITEM", itemX, headerY, { characterSpacing: 1 });
  doc.text("QTY", qtyRight - 40, headerY, { width: 40, align: "right", characterSpacing: 1 });
  doc.text("UNIT PRICE", unitRight - 86, headerY, {
    width: 86,
    align: "right",
    characterSpacing: 1,
  });
  doc.text("AMOUNT", amountRight - 86, headerY, {
    width: 86,
    align: "right",
    characterSpacing: 1,
  });

  const rows = order.items.map((item, i) => {
    const invoice = getItemInvoice(order, i);
    const textTop = tableY + 30 + i * 42;
    const nameOptions = { width: itemWidth, lineGap: 1.5 };
    doc.font("Bold").fontSize(10);
    const nameHeight = doc.heightOfString(invoice.item.name, nameOptions);
    const meta = [
      `Size: ${invoice.item.size}`,
      `Colour: ${invoice.item.color}`,
      `SKU: ${invoice.item.slug}`,
    ].join("  ·  ");
    const metaOptions = { width: itemWidth, lineGap: 1.5 };
    doc.font("Regular").fontSize(7.8);
    const metaHeight = doc.heightOfString(meta, metaOptions);
    const rowHeight = Math.max(50, 12 + nameHeight + 4 + metaHeight + 14);

    const textTop2 = tableY + 30 + i * 42;
    doc.fillColor(COLORS.ink).font("Bold").fontSize(10);
    doc.text(invoice.item.name, itemX, textTop2, nameOptions);
    doc.fillColor(COLORS.muted).font("Regular").fontSize(7.8);
    doc.text(meta, itemX, textTop2 + nameHeight + 3, metaOptions);

    doc.fillColor(COLORS.ink).font("Regular").fontSize(9);
    doc.text(String(invoice.item.qty), qtyRight - 40, textTop2, { width: 40, align: "right" });
    doc.text(formatINR(invoice.item.price), unitRight - 86, textTop2, {
      width: 86,
      align: "right",
    });
    doc.font("Bold").text(formatINR(invoice.lineTotal), amountRight - 86, textTop2, {
      width: 86,
      align: "right",
    });

    if (i < order.items.length - 1) {
      const rowBottom = textTop2 + rowHeight;
      doc
        .moveTo(left, rowBottom)
        .lineTo(right, rowBottom)
        .lineWidth(0.6)
        .strokeColor(COLORS.line)
        .stroke();
    }
  });

  // Notes (left) + amounts summary (right)
  const summaryTop = tableY + 30 + order.items.length * 42 + 22;
  let notesY = summaryTop;
  doc
    .fillColor(COLORS.goldText)
    .font("Bold")
    .fontSize(7.4)
    .text("PAYMENT", left, notesY, { characterSpacing: 1.1 });
  notesY += 13;
  doc
    .fillColor(COLORS.ink)
    .font("Bold")
    .fontSize(9)
    .text(`${paymentMethodLabel(order)} · ${paymentStatusLabel(order)}`, left, notesY, {
      width: 250,
    });
  notesY += 15;
  doc.fillColor(COLORS.muted).font("Regular").fontSize(7.8).lineGap(2);
  if (order.razorpayPaymentId) {
    doc.text(`Razorpay payment ID: ${order.razorpayPaymentId}`, left, notesY, {
      width: 250,
      lineGap: 2,
    });
    notesY +=
      doc.heightOfString(`Razorpay payment ID: ${order.razorpayPaymentId}`, {
        width: 250,
        lineGap: 2,
      }) + 6;
  }
  if (order.paymentMethod === "online" && order.paymentStatus !== "paid") {
    doc.text(
      "Online payment has not been completed for this order. This invoice is issued for reference.",
      left,
      notesY,
      { width: 250, lineGap: 2 },
    );
    notesY +=
      doc.heightOfString(
        "Online payment has not been completed for this order. This invoice is issued for reference.",
        { width: 250, lineGap: 2 },
      ) + 6;
  }
  const allocationNote =
    order.items.length > 1
      ? "Order-level discount and shipping are allocated to items in proportion to their value."
      : "This invoice covers the complete order.";
  doc.fillColor(COLORS.muted).font("Regular").fontSize(7.6).lineGap(2);
  doc.text(allocationNote, left, notesY, { width: 250, lineGap: 2 });
  notesY += doc.heightOfString(allocationNote, { width: 250, lineGap: 2 });
  const notesBottom = notesY + 6;

  const summaryX = left + 280;
  const summaryWidth = right - summaryX;
  let summaryY = summaryTop;
  const itemWord = order.items.reduce((sum, entry) => sum + entry.qty, 0) === 1 ? "item" : "items";
  const orderMeta = `Order ${order.orderNumber}  ·  ${order.items.reduce((sum, entry) => sum + entry.qty, 0)} ${itemWord}  ·  ${paymentMethodLabel(order)} · ${paymentStatusLabel(order)}`;
  doc.fillColor(COLORS.ink).font("Regular").fontSize(8.2);
  doc.text(orderMeta, summaryX, summaryY, { width: summaryWidth - 24 });

  const itemSubtotal = round2(order.items.reduce((sum, entry) => sum + entry.price * entry.qty, 0));
  const discount = round2(order.discount || 0);
  const shipping = round2(order.shippingFee || 0);
  const total = round2(order.total);

  const summaryRows = [
    ["Subtotal", formatINR(itemSubtotal)],
    ["Discount", `−${formatINR(discount)}`, discount > 0],
    ["Shipping", formatINR(shipping), shipping > 0],
    ["Order total", formatINR(total)],
  ];
  for (const [label, value, hasValue] of summaryRows) {
    if (!hasValue) continue;
    doc.fillColor(COLORS.muted).font("Regular").fontSize(8.6);
    doc.text(label, summaryX, summaryY, { width: summaryWidth - 82, lineGap: 1.5 });
    doc.fillColor(COLORS.ink).font("Regular").fontSize(8.6);
    doc.text(value, summaryX + summaryWidth - 82, summaryY, { width: 82, align: "right" });
    summaryY += 16;
  }

  summaryY += 2;
  doc
    .moveTo(summaryX, summaryY)
    .lineTo(right, summaryY)
    .lineWidth(0.6)
    .strokeColor(COLORS.line)
    .stroke();
  summaryY += 8;

  doc.rect(summaryX, summaryY, summaryWidth, 30).fill(COLORS.goldSoft);
  doc.fillColor(COLORS.ink).font("Bold").fontSize(10.5);
  doc.text("Invoice total", summaryX + 8, summaryY + 9);
  doc.text(formatINR(invoice.invoiceTotal), summaryX + summaryWidth - 92, summaryY + 9, {
    width: 84,
    align: "right",
  });
  summaryY += 30;
  const summaryBottom = summaryY + 6;

  // Full-width order summary strip
  const orderBoxY = Math.max(notesBottom, summaryBottom) + 22;
  const orderBoxHeight = 54;
  doc.roundedRect(left, orderBoxY, contentWidth, orderBoxHeight, 2).fill(COLORS.surface);
  doc
    .fillColor(COLORS.goldText)
    .font("Bold")
    .fontSize(7.2)
    .text("ORDER SUMMARY", left + 12, orderBoxY + 9, { characterSpacing: 1.1 });

  const orderMeta2 = `Order ${order.orderNumber}  ·  ${invoice.itemCount} ${itemWord}  ·  ${paymentMethodLabel(order)} · ${paymentStatusLabel(order)}`;
  doc.fillColor(COLORS.ink).font("Regular").fontSize(8.2);
  doc.text(orderMeta2, left + 12, orderBoxY + 21, { width: contentWidth - 24 });

  const orderTotals = [
    `Subtotal ${formatINR(invoice.subtotal)}`,
    invoice.discount > 0 ? `Discount −${formatINR(invoice.discount)}` : null,
    invoice.shipping > 0 ? `Shipping ${formatINR(invoice.shipping)}` : "Shipping Complimentary",
    `Order total ${formatINR(invoice.orderTotal)}`,
  ]
    .filter(Boolean)
    .join("  ·  ");
  doc.fillColor(COLORS.muted).font("Regular").fontSize(8.2);
  doc.text(orderTotals, left + 12, orderBoxY + 34, { width: contentWidth - 24 });

  // Footer
  const footerY = doc.page.height - 58;
  doc
    .moveTo(left, footerY - 10)
    .lineTo(right, footerY - 10)
    .lineWidth(0.6)
    .strokeColor(COLORS.line)
    .stroke();
  doc.fillColor(COLORS.muted).font("Regular").fontSize(7.6);
  doc.text(`Thank you for shopping with ${SHOP.name}.`, left, footerY, {
    width: contentWidth,
    align: "center",
  });
  doc
    .fontSize(7)
    .text(
      "This is a computer-generated invoice and does not require a signature.",
      left,
      footerY + 12,
      { width: contentWidth, align: "center" },
    );

  doc.end();
  return { pdfPromise: finished };
}

export async function downloadInvoice(req, res, next) {
  try {
    // Scope strictly to the signed-in owner's orders.
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) {
      res.status(404).json({ message: "Order not found" });
      return;
    }

    const itemIndex = Number(req.query.item ?? -1);
    if (itemIndex >= 0 && itemIndex < (order.items?.length || 0)) {
      // Single item invoice
      const { pdfPromise } = buildInvoicePdf(order, itemIndex, req.user.email);
      const pdf = await pdfPromise;

      const lineNumber = String(itemIndex + 1).padStart(2, "0");
      const filename = `K2-Invoice-${safeFilenamePart(order.orderNumber)}-${lineNumber}-${safeFilenamePart(order.items[itemIndex].slug)}.pdf`;

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.setHeader("Content-Length", pdf.length);
      res.setHeader("Cache-Control", "private, no-store");
      res.send(pdf);
    } else {
      res.status(400).json({ message: "Invalid invoice item" });
    }
  } catch (err) {
    next(err);
  }
}
