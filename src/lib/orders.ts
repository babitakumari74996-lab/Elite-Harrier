import { apiFetch } from "@/lib/api";
import type { CartLine } from "@/store/shop";

export type PaymentMethod = "online" | "cod";

export type OrderAddress = {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
};

export type OrderItem = {
  name: string;
  slug: string;
  image: string;
  price: number;
  size: string;
  color: string;
  qty: number;
};

export type OrderRecord = {
  id: string;
  orderNumber: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  couponCode: string;
  shippingFee: number;
  total: number;
  status: string;
  paymentMethod?: PaymentMethod;
  paymentStatus?: string;
  shippingAddress: OrderAddress;
  createdAt: string;
  deliveryDate?: string;
  deliveryDelayNote?: string;
  deliveredAt?: string | null;
  updatedAt?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  cancellationNote?: string;
  cancelledAt?: string | null;
  refundId?: string;
  refundStatus?: string;
  refundScreenshot?: string;
};

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

export const DEFAULT_DELIVERY_DAYS = 4;

export function getOrderDeliveryDate(
  order: Pick<OrderRecord, "deliveryDate" | "createdAt">,
): Date {
  if (order.deliveryDate) {
    const saved = new Date(order.deliveryDate);
    if (!Number.isNaN(saved.getTime())) return saved;
  }
  const created = order.createdAt ? new Date(order.createdAt) : new Date();
  const base = Number.isNaN(created.getTime()) ? Date.now() : created.getTime();
  return new Date(base + DEFAULT_DELIVERY_DAYS * 24 * 60 * 60 * 1000);
}

export function deliveryDateInputValue(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

const DELIVERED_CANCEL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export function canCustomerCancelOrder(
  order: Pick<OrderRecord, "status" | "deliveredAt" | "updatedAt" | "createdAt">,
): boolean {
  const status = String(order.status || "").trim().toLowerCase();
  if (status === "cancelled") return false;
  if (status === "delivered") {
    const raw = order.deliveredAt || order.updatedAt || order.createdAt;
    const deliveredAt = raw ? new Date(raw) : null;
    if (!deliveredAt || Number.isNaN(deliveredAt.getTime())) return false;
    return Date.now() - deliveredAt.getTime() <= DELIVERED_CANCEL_WINDOW_MS;
  }
  return true;
}

export type AdminOrderRecord = OrderRecord & {
  customer?: {
    id?: string;
    name?: string;
    email?: string;
    phone?: string;
    avatar?: string;
  };
  notes?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  updatedAt?: string;
};

export async function createOrder(
  token: string,
  input: {
    items: CartLine[];
    coupon?: string | null;
    shippingAddress: OrderAddress;
    paymentMethod: PaymentMethod;
  },
): Promise<OrderRecord> {
  const data = await apiFetch<{ order: OrderRecord }>("/orders", {
    method: "POST",
    token,
    body: {
      items: input.items.map(({ slug, name, image, price, size, color, qty }) => ({
        slug,
        name,
        image,
        price,
        size,
        color,
        qty,
      })),
      ...(input.coupon ? { couponCode: input.coupon } : {}),
      paymentMethod: input.paymentMethod,
      shippingAddress: input.shippingAddress,
    },
  });
  return data.order;
}

export async function fetchMyOrders(token: string): Promise<OrderRecord[]> {
  const data = await apiFetch<{ orders: OrderRecord[] }>("/orders", { token });
  return data.orders ?? [];
}

export async function fetchOrder(token: string, orderId: string): Promise<OrderRecord> {
  const data = await apiFetch<{ order: OrderRecord }>(`/orders/${encodeURIComponent(orderId)}`, {
    token,
  });
  return data.order;
}

export async function cancelMyOrder(
  token: string,
  orderId: string,
  cancellationNote: string,
): Promise<OrderRecord> {
  const data = await apiFetch<{ order: OrderRecord }>(
    `/orders/${encodeURIComponent(orderId)}/cancel`,
    {
      method: "POST",
      token,
      body: { cancellationNote },
    },
  );
  return data.order;
}

// ---------------------------------------------------------------------------
// Admin order API
// ---------------------------------------------------------------------------

export async function fetchAllOrders(token: string): Promise<AdminOrderRecord[]> {
  const data = await apiFetch<{ orders: AdminOrderRecord[] }>("/admin/orders", { token });
  return data.orders ?? [];
}

export async function updateOrderRecord(
  token: string,
  orderId: string,
  input: {
    status?: OrderStatus;
    paymentStatus?: PaymentStatus;
    trackingNumber?: string;
    trackingUrl?: string;
    notes?: string;
    cancellationNote?: string;
    refundScreenshot?: string;
    deliveryDate?: string;
    deliveryDelayNote?: string;
  },
): Promise<AdminOrderRecord> {
  const data = await apiFetch<{ order: AdminOrderRecord }>(
    `/admin/orders/${encodeURIComponent(orderId)}`,
    { method: "PATCH", token, body: input },
  );
  return data.order;
}

export async function deleteOrderRecord(token: string, orderId: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/admin/orders/${encodeURIComponent(orderId)}`, {
    method: "DELETE",
    token,
  });
}

export type RazorpayOrderSession = {
  keyId: string;
  razorpayOrderId: string;
  amount: number;
  currency: string;
  order: OrderRecord;
};

export async function initiateRazorpayPayment(
  token: string,
  orderId: string,
): Promise<RazorpayOrderSession> {
  return apiFetch<RazorpayOrderSession>("/payments/razorpay/order", {
    method: "POST",
    token,
    body: { orderId },
  });
}

export async function verifyRazorpayPayment(
  token: string,
  input: {
    orderId: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  },
): Promise<OrderRecord> {
  const data = await apiFetch<{ order: OrderRecord }>("/payments/razorpay/verify", {
    method: "POST",
    token,
    body: input,
  });
  return data.order;
}

/**
 * Fetches the server-rendered PDF invoice for one product in an order and
 * triggers a real file download in the browser. Returns the downloaded name.
 */
export async function downloadOrderInvoice(
  token: string,
  orderId: string,
  itemIndex: number,
  fallbackFilename: string
): Promise<string> {
  const res = await fetch(
    `/api/orders/${encodeURIComponent(orderId)}/invoice?item=${encodeURIComponent(itemIndex)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );

  if (!res.ok) {
    let message = `Could not download invoice (${res.status})`;
    try {
      const data = (await res.json()) as { message?: unknown };
      if (data && typeof data.message === "string" && data.message) message = data.message;
    } catch {
      // Response had no JSON body
    }
    throw new Error(message);
  }

  const blob = await res.blob();
  if (blob.size === 0) throw new Error("The invoice file was empty");

  const filename = fallbackFilename || `invoice-${orderId}.pdf`;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  return filename;
}