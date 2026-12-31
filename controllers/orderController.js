import Order from "../models/Order.js";
import Product from "../models/Product.js";

const COUPON_RATES = { NOIR10: 0.1, ATELIER20: 0.2 };
export const DEFAULT_DELIVERY_DAYS = 4;

export function getOrderDeliveryDate(order) {
  const saved = order?.deliveryDate ? new Date(order.deliveryDate) : null;
  if (saved && !Number.isNaN(saved.getTime())) return saved;
  const created = order?.createdAt ? new Date(order.createdAt) : new Date();
  const base = Number.isNaN(created.getTime()) ? Date.now() : created.getTime();
  return new Date(base + DEFAULT_DELIVERY_DAYS * 24 * 60 * 60 * 1000);
}

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function requiredString(value, label, maxLength) {
  const text = String(value ?? "").trim();
  if (!text) throw badRequest(`${label} is required`);
  if (text.length > maxLength) throw badRequest(`${label} is too long`);
  return text;
}

function optionalString(value, label, maxLength) {
  const text = String(value ?? "").trim();
  if (text.length > maxLength) throw badRequest(`${label} is too long`);
  return text;
}

function cleanAddress(raw, fallback) {
  const source = raw && typeof raw === "object" ? raw : fallback;
  if (!source) throw badRequest("Please add a delivery address");

  return {
    fullName: requiredString(source.fullName, "Full name", 120),
    phone: requiredString(source.phone, "Phone number", 20),
    line1: requiredString(source.line1, "Address line 1", 200),
    line2: optionalString(source.line2, "Address line 2", 200),
    city: requiredString(source.city, "City", 100),
    state: requiredString(source.state, "State", 100),
    pincode: requiredString(source.pincode, "Pincode", 12),
    country: optionalString(source.country, "Country", 60) || "India",
  };
}

export function toPublicOrder(order) {
  return {
    id: order._id.toString(),
    orderNumber: order.orderNumber,
    items: (order.items || []).map((item) => ({
      name: item.name,
      slug: item.slug,
      image: item.image || "",
      price: item.price,
      size: item.size,
      color: item.color,
      qty: item.qty,
    })),
    subtotal: order.subtotal,
    discount: order.discount || 0,
    couponCode: order.couponCode || "",
    shippingFee: order.shippingFee || 0,
    total: order.total,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    shippingAddress: order.shippingAddress,
    deliveryDate: getOrderDeliveryDate(order),
    deliveryDelayNote: order.deliveryDelayNote || "",
    deliveredAt: order.deliveredAt || null,
    trackingNumber: order.trackingNumber || "",
    trackingUrl: order.trackingUrl || "",
    cancellationNote: order.cancellationNote || "",
    cancelledAt: order.cancelledAt || null,
    refundId: order.refundId || "",
    refundStatus: order.refundStatus || "",
    refundScreenshot: order.refundScreenshot || "",
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

export async function createOrder(req, res, next) {
  try {
    const rawItems = req.body?.items;
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      throw badRequest("Your cart is empty");
    }
    if (rawItems.length > 50) {
      throw badRequest("Too many items in one order");
    }

    const items = rawItems.map((raw, index) => {
      const price = Number(raw?.price);
      const qty = Number(raw?.qty);
      if (!Number.isFinite(price) || price < 0) {
        throw badRequest(`Item ${index + 1} has an invalid price`);
      }
      if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
        throw badRequest(`Item ${index + 1} has an invalid quantity`);
      }
      return {
        name: requiredString(raw?.name, `Item ${index + 1} name`, 200),
        slug: requiredString(raw?.slug, `Item ${index + 1} slug`, 120),
        image: optionalString(raw?.image, `Item ${index + 1} image`, 2000),
        price: round2(price),
        size: requiredString(raw?.size, `Item ${index + 1} size`, 40),
        color: requiredString(raw?.color, `Item ${index + 1} color`, 60),
        qty,
      };
    });

    const subtotal = round2(items.reduce((sum, item) => sum + item.price * item.qty, 0));

    // Never let an out-of-stock catalogue product be ordered from a stale cart.
    const catalogProducts = await Product.find({
      slug: { $in: [...new Set(items.map((item) => item.slug))] },
    }).select("name slug stock");
    const stockBySlug = new Map(catalogProducts.map((product) => [product.slug, product]));
    for (const item of items) {
      const catalogProduct = stockBySlug.get(item.slug);
      if (catalogProduct && Number(catalogProduct.stock ?? 0) <= 0) {
        throw badRequest(`${catalogProduct.name || item.name} is out of stock`);
      }
    }

    let couponCode;
    let discount = 0;
    const rawCoupon = req.body?.couponCode ?? req.body?.coupon;
    if (rawCoupon) {
      const code = String(rawCoupon).trim().toUpperCase();
      const rate = COUPON_RATES[code];
      if (rate) {
        couponCode = code;
        discount = round2(subtotal * rate);
      }
    }

    const shippingFee = subtotal > 500 || subtotal === 0 ? 0 : 25;
    const total = round2(subtotal - discount + shippingFee);

    const fallbackAddress =
      req.user.addresses?.find((address) => address.isDefault) || req.user.addresses?.[0] || null;
    const shippingAddress = cleanAddress(req.body?.shippingAddress, fallbackAddress);

    const paymentMethod = String(req.body?.paymentMethod ?? "cod")
      .trim()
      .toLowerCase();
    if (!["cod", "online"].includes(paymentMethod)) {
      throw badRequest("Invalid payment method");
    }

    const order = await Order.create({
      user: req.user._id,
      items,
      subtotal,
      discount,
      ...(couponCode ? { couponCode } : {}),
      shippingFee,
      total,
      paymentMethod,
      paymentStatus: "pending",
      shippingAddress,
      deliveryDate: new Date(Date.now() + DEFAULT_DELIVERY_DAYS * 24 * 60 * 60 * 1000),
    });

    res.status(201).json({ order: toPublicOrder(order) });
  } catch (err) {
    next(err);
  }
}

export async function listMyOrders(req, res, next) {
  try {
    // Always scope to the authenticated user — never trust a client-supplied id.
    const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(100);
    res.json({ orders: orders.map(toPublicOrder) });
  } catch (err) {
    next(err);
  }
}

export async function getMyOrder(req, res, next) {
  try {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) {
      res.status(404).json({ message: "Order not found" });
      return;
    }
    res.json({ order: toPublicOrder(order) });
  } catch (err) {
    next(err);
  }
}

export async function cancelMyOrder(req, res, next) {
  try {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) {
      res.status(404).json({ message: "Order not found" });
      return;
    }

    const currentStatus = String(order.status || "pending").toLowerCase();
    if (currentStatus === "cancelled") {
      res.status(400).json({ message: "This order is already cancelled" });
      return;
    }
    if (currentStatus === "delivered") {
      const deliveredAt = order.deliveredAt
        ? new Date(order.deliveredAt)
        : new Date(order.updatedAt || order.createdAt);
      const ageMs = Date.now() - deliveredAt.getTime();
      const cancellationWindowMs = 7 * 24 * 60 * 60 * 1000;
      if (Number.isNaN(ageMs) || ageMs > cancellationWindowMs) {
        res.status(400).json({
          message: "Delivered orders can only be cancelled within 7 days of delivery",
        });
        return;
      }
    }

    const cancellationNote = String(req.body?.cancellationNote ?? "").trim();
    if (!cancellationNote) {
      res.status(400).json({ message: "Cancellation note is required" });
      return;
    }
    if (cancellationNote.length > 1000) {
      res.status(400).json({ message: "Cancellation note is too long (max 1000 characters)" });
      return;
    }

    order.status = "cancelled";
    order.cancellationNote = cancellationNote;
    order.cancelledAt = new Date();
    await order.save();
    res.json({ order: toPublicOrder(order) });
  } catch (err) {
    next(err);
  }
}
