import crypto from "node:crypto";
import Order from "../models/Order.js";
import { toPublicOrder } from "./orderController.js";

const RAZORPAY_API_BASE = (process.env.RAZORPAY_API_BASE || "https://api.razorpay.com/v1").replace(
  /\/+$/,
  "",
);

function httpError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function razorpayConfig() {
  const keyId = String(process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = String(process.env.RAZORPAY_KEY_SECRET || "").trim();
  if (!keyId || !keySecret) {
    const err = new Error(
      "Online payments are not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to the server .env.",
    );
    err.status = 503;
    throw err;
  }
  return { keyId, keySecret };
}

function basicAuth(keyId, keySecret) {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

/**
 * Creates a Razorpay order for an existing, user-owned, unpaid online order.
 * The amount is always taken from the saved order total — never from the client.
 */
export async function createRazorpayOrder(req, res, next) {
  try {
    const { keyId, keySecret } = razorpayConfig();
    const orderId = String(req.body?.orderId ?? "").trim();
    if (!orderId) throw httpError("Order id is required");

    const order = await Order.findOne({ _id: orderId, user: req.user._id });
    if (!order) {
      res.status(404).json({ message: "Order not found" });
      return;
    }
    if (order.paymentMethod !== "online") {
      throw httpError("This order is not an online payment order");
    }
    if (order.paymentStatus === "paid") {
      throw httpError("This order has already been paid");
    }

    const amount = Math.round(Number(order.total) * 100);
    if (!Number.isFinite(amount) || amount < 100) {
      throw httpError("Order total is too low for online payment");
    }

    let response;
    let data = null;
    try {
      response = await fetch(`${RAZORPAY_API_BASE}/orders`, {
        method: "POST",
        headers: {
          Authorization: basicAuth(keyId, keySecret),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount,
          currency: "INR",
          receipt: order.orderNumber,
          notes: {
            orderId: order._id.toString(),
            orderNumber: order.orderNumber,
          },
        }),
      });
      data = await response.json().catch(() => null);
    } catch {
      // Don't leave an unusable pending order behind if the gateway is unreachable.
      await Order.deleteOne({ _id: order._id, paymentStatus: "pending" });
      throw httpError("Could not reach Razorpay. Please try again.", 502);
    }

    if (!response.ok) {
      await Order.deleteOne({ _id: order._id, paymentStatus: "pending" });
      const unauthorized = response.status === 401;
      throw httpError(
        unauthorized
          ? "Razorpay authentication failed — check the server API keys"
          : data?.error?.description || "Could not start Razorpay payment",
        502,
      );
    }

    if (!data?.id) {
      await Order.deleteOne({ _id: order._id, paymentStatus: "pending" });
      throw httpError("Razorpay did not return an order id", 502);
    }

    order.razorpayOrderId = data.id;
    await order.save();

    res.status(201).json({
      keyId,
      razorpayOrderId: data.id,
      amount: data.amount,
      currency: data.currency || "INR",
      order: toPublicOrder(order),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Verifies Razorpay's HMAC signature and marks the local order as paid.
 */
export async function verifyRazorpayPayment(req, res, next) {
  try {
    const { keySecret } = razorpayConfig();
    const orderId = String(req.body?.orderId ?? "").trim();
    const razorpayOrderId = String(req.body?.razorpay_order_id ?? "").trim();
    const razorpayPaymentId = String(req.body?.razorpay_payment_id ?? "").trim();
    const razorpaySignature = String(req.body?.razorpay_signature ?? "").trim();

    if (!orderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      throw httpError("Missing payment verification details");
    }

    const order = await Order.findOne({ _id: orderId, user: req.user._id });
    if (!order) {
      res.status(404).json({ message: "Order not found" });
      return;
    }
    if (order.paymentMethod !== "online") {
      throw httpError("This order is not an online payment order");
    }
    if (order.paymentStatus === "paid") {
      res.json({ order: toPublicOrder(order) });
      return;
    }
    if (!order.razorpayOrderId || order.razorpayOrderId !== razorpayOrderId) {
      throw httpError("Payment does not match this order");
    }

    const expected = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest("hex");
    const expectedBuffer = Buffer.from(expected, "utf8");
    const receivedBuffer = Buffer.from(razorpaySignature.toLowerCase(), "utf8");
    const validSignature =
      expectedBuffer.length === receivedBuffer.length &&
      crypto.timingSafeEqual(expectedBuffer, receivedBuffer);

    if (!validSignature) {
      throw httpError("Payment verification failed");
    }

    order.razorpayPaymentId = razorpayPaymentId;
    order.paymentStatus = "paid";
    order.status = "confirmed";
    await order.save();

    res.json({ order: toPublicOrder(order) });
  } catch (err) {
    next(err);
  }
}
