import Order from "../models/Order.js";
import { getOrderDeliveryDate, toPublicOrder } from "./orderController.js";

const DELIVERY_DATE_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function deliveryDateKey(date) {
  return DELIVERY_DATE_FORMAT.format(date);
}

function parseDeliveryDateInput(value) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? new Date(`${text}T12:00:00.000Z`)
    : new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

export const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded"];

const STATUS_RANK = {
  pending: 0,
  confirmed: 0,
  processing: 1,
  shipped: 2,
  delivered: 3,
};

function toAdminOrder(order, customer) {
  const publicOrder = toPublicOrder(order);
  const user = customer && typeof customer === "object" ? customer : null;
  return {
    ...publicOrder,
    customer: user
      ? {
          id: user._id?.toString?.() || "",
          name: user.name || publicOrder.shippingAddress?.fullName || "Customer",
          email: user.email || "",
          phone: user.phone || publicOrder.shippingAddress?.phone || "",
          avatar: user.avatar || "",
        }
      : {
          id: "",
          name: publicOrder.shippingAddress?.fullName || "Guest customer",
          email: "",
          phone: publicOrder.shippingAddress?.phone || "",
          avatar: "",
        },
    notes: order.notes || "",
    trackingNumber: order.trackingNumber || "",
    trackingUrl: order.trackingUrl || "",
    razorpayOrderId: order.razorpayOrderId || "",
    razorpayPaymentId: order.razorpayPaymentId || "",
    cancellationNote: order.cancellationNote || "",
    cancelledAt: order.cancelledAt || null,
    refundId: order.refundId || "",
    refundStatus: order.refundStatus || "",
    refundScreenshot: order.refundScreenshot || "",
    updatedAt: order.updatedAt,
  };
}

export async function listAdminOrders(_req, res, next) {
  try {
    const orders = await Order.find({})
      .sort({ createdAt: -1, _id: -1 })
      .limit(500)
      .populate("user", "name email phone avatar");
    res.json({ orders: orders.map((order) => toAdminOrder(order, order.user)) });
  } catch (err) {
    next(err);
  }
}

export async function getAdminOrder(req, res, next) {
  try {
    const order = await Order.findById(req.params.id).populate("user", "name email phone avatar");
    if (!order) {
      res.status(404).json({ message: "Order not found" });
      return;
    }
    res.json({ order: toAdminOrder(order, order.user) });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminOrder(req, res, next) {
  try {
    const order = await Order.findById(req.params.id).populate("user", "name email phone avatar");
    if (!order) {
      res.status(404).json({ message: "Order not found" });
      return;
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};

    if (body.status !== undefined) {
      const status = String(body.status).trim().toLowerCase();
      if (!ORDER_STATUSES.includes(status)) {
        res.status(400).json({ message: "Invalid order status" });
        return;
      }
      const currentStatus = String(order.status || "pending").toLowerCase();
      if (status === "cancelled" && currentStatus !== "cancelled") {
        if (currentStatus === "delivered") {
          res.status(400).json({ message: "Delivered orders cannot be cancelled" });
          return;
        }

        const cancellationNote = String(body.cancellationNote ?? "").trim();
        if (!cancellationNote) {
          res.status(400).json({ message: "Cancellation note is required" });
          return;
        }
        if (cancellationNote.length > 1000) {
          res.status(400).json({ message: "Cancellation note is too long (max 1000 characters)" });
          return;
        }

        let refundScreenshot = "";
        if (body.refundScreenshot !== undefined) {
          refundScreenshot = String(body.refundScreenshot ?? "").trim();
          if (refundScreenshot.length > 2000) {
            res.status(400).json({ message: "Refund screenshot URL is too long" });
            return;
          }
        }

        // Refunds are handled manually by the admin via UPI. A payment/refund
        // screenshot is mandatory proof before any order can be cancelled.
        if (!refundScreenshot) {
          res.status(400).json({
            message: "Payment/refund screenshot is required to cancel the order",
          });
          return;
        }
        const needsManualRefund =
          order.paymentMethod === "online" && order.paymentStatus === "paid";

        order.cancellationNote = cancellationNote;
        order.cancelledAt = new Date();
        if (refundScreenshot) order.refundScreenshot = refundScreenshot;
        if (needsManualRefund) {
          order.paymentStatus = "refunded";
          order.refundStatus = order.refundStatus || "completed";
        }
      } else if (status !== currentStatus) {
        if (currentStatus === "cancelled") {
          res.status(400).json({ message: "Cancelled orders cannot be moved back" });
          return;
        }
        const currentRank = STATUS_RANK[currentStatus] ?? 0;
        const nextRank = STATUS_RANK[status] ?? 0;
        if (nextRank < currentRank) {
          res.status(400).json({ message: "Order status cannot be moved backwards" });
          return;
        }
        if (nextRank > currentRank + 1) {
          res.status(400).json({
            message: "Order status can only move to the next step",
          });
          return;
        }
      }
      if (status === "delivered" && currentStatus !== "delivered" && !order.deliveredAt) {
        order.deliveredAt = new Date();
      }
      order.status = status;
    }

    // Admin can upload a refund screenshot for an already-cancelled order.
    // This completes the refund (no Razorpay API call) and makes the
    // screenshot visible to the customer.
    if (body.refundScreenshot !== undefined && order.status === "cancelled") {
      const refundScreenshot = String(body.refundScreenshot ?? "").trim();
      if (refundScreenshot.length > 2000) {
        res.status(400).json({ message: "Refund screenshot URL is too long" });
        return;
      }
      if (refundScreenshot) {
        order.refundScreenshot = refundScreenshot;
        if (order.paymentMethod === "online") {
          order.paymentStatus = "refunded";
          order.refundStatus = "completed";
        }
      }
    }

    if (body.paymentStatus !== undefined) {
      const paymentStatus = String(body.paymentStatus).trim().toLowerCase();
      if (!PAYMENT_STATUSES.includes(paymentStatus)) {
        res.status(400).json({ message: "Invalid payment status" });
        return;
      }
      order.paymentStatus = paymentStatus;
    }

    if (body.trackingNumber !== undefined) {
      const trackingNumber = String(body.trackingNumber ?? "").trim();
      if (trackingNumber.length > 120) {
        res.status(400).json({ message: "Tracking number is too long (max 120 characters)" });
        return;
      }
      order.trackingNumber = trackingNumber;
    }

    if (body.trackingUrl !== undefined) {
      const trackingUrl = String(body.trackingUrl ?? "").trim();
      if (trackingUrl.length > 500) {
        res.status(400).json({ message: "Tracking URL is too long (max 500 characters)" });
        return;
      }
      order.trackingUrl = trackingUrl;
    }

    if (body.notes !== undefined) {
      const notes = String(body.notes ?? "").trim();
      if (notes.length > 1000) {
        res.status(400).json({ message: "Admin notes are too long (max 1000 characters)" });
        return;
      }
      order.notes = notes;
    }

    if (body.deliveryDate !== undefined) {
      const nextDeliveryDate = parseDeliveryDateInput(body.deliveryDate);
      if (!nextDeliveryDate) {
        res.status(400).json({ message: "Invalid delivery date" });
        return;
      }
      const currentKey = deliveryDateKey(getOrderDeliveryDate(order));
      const nextKey = deliveryDateKey(nextDeliveryDate);
      if (nextKey < currentKey) {
        res.status(400).json({ message: "Delivery date can only be extended" });
        return;
      }
      const delayNote = String(
        body.deliveryDelayNote !== undefined
          ? body.deliveryDelayNote
          : order.deliveryDelayNote || "",
      ).trim();
      if (delayNote.length > 500) {
        res.status(400).json({ message: "Late delivery note is too long (max 500 characters)" });
        return;
      }
      if (nextKey > currentKey && !delayNote) {
        res.status(400).json({
          message: "Late delivery note is required when extending the delivery date",
        });
        return;
      }
      order.deliveryDate = nextDeliveryDate;
      order.deliveryDelayNote = delayNote;
    } else if (body.deliveryDelayNote !== undefined) {
      const delayNote = String(body.deliveryDelayNote ?? "").trim();
      if (delayNote.length > 500) {
        res.status(400).json({ message: "Late delivery note is too long (max 500 characters)" });
        return;
      }
      order.deliveryDelayNote = delayNote;
    }

    await order.save();
    res.json({ order: toAdminOrder(order, order.user) });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminOrder(req, res, next) {
  try {
    const order = await Order.findByIdAndDelete(req.params.id);
    if (!order) {
      res.status(404).json({ message: "Order not found" });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
