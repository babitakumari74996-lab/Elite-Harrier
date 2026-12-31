import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, Clock3 } from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/store/auth";
import { shopConfig } from "@/config/shop.config";
import { fetchOrder, type OrderRecord } from "@/lib/orders";
import { formatPrice } from "@/lib/products";
import { InvoiceDownloadButton } from "@/components/site/InvoiceDownloadButton";

const searchSchema = z.object({
  orderId: z.string().optional(),
});

export const Route = createFileRoute("/order-success")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: `Order successful — ${shopConfig.shopName}` },
      { name: "description", content: "Your order has been placed successfully." },
      { property: "og:title", content: `Order successful — ${shopConfig.shopName}` },
      { property: "og:description", content: "Your order has been placed successfully." },
      { property: "og:url", content: "/order-success" },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "/order-success" }],
  }),
  component: OrderSuccessPage,
});

function formatOrderDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatPayment(order: OrderRecord) {
  const method = order.paymentMethod === "online" ? "Pay Online" : "Cash on Delivery";
  const status =
    order.paymentStatus === "paid"
      ? "Paid"
      : order.paymentStatus === "failed"
        ? "Failed"
        : order.paymentStatus === "refunded"
          ? "Refunded"
          : order.paymentMethod === "cod"
            ? "Pay on delivery"
            : "Payment pending";
  return `${method} · ${status}`;
}

const primaryActionClass =
  "cursor-pointer bg-gold px-8 py-4 text-center font-display text-[0.7rem] uppercase tracking-[0.3em] text-background transition-colors hover:bg-gold/90";
const secondaryActionClass =
  "cursor-pointer border border-border px-8 py-4 text-center font-display text-[0.7rem] uppercase tracking-[0.3em] text-foreground transition-colors hover:border-gold hover:text-gold";

function OrderSuccessPage() {
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const orderId = (Route.useSearch().orderId ?? "").trim();

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!token || !orderId) {
      setOrder(null);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    fetchOrder(token, orderId)
      .then((record) => {
        if (!cancelled) setOrder(record);
      })
      .catch((err) => {
        if (!cancelled) {
          setOrder(null);
          setError(err instanceof Error ? err.message : "Could not load your order");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, orderId, reloadKey]);

  if (!token || !user) {
    return (
      <div className="mx-auto max-w-md px-5 pb-32 pt-36 text-center md:pt-44">
        <p className="eyebrow">Order</p>
        <h1 className="mt-4 font-display text-4xl">Sign in to view your order</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Sign in to your account to see your order details.
        </p>
        <Link to="/account" className={`mt-8 inline-block ${primaryActionClass}`}>
          Sign in
        </Link>
      </div>
    );
  }

  if (!orderId) {
    return (
      <div className="mx-auto max-w-md px-5 pb-32 pt-36 text-center md:pt-44">
        <p className="eyebrow">Order</p>
        <h1 className="mt-4 font-display text-4xl">Order not found</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          We couldn't find which order you're looking for.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <Link to="/account" className={primaryActionClass}>
            View My Orders
          </Link>
          <Link to="/shop" className={secondaryActionClass}>
            Continue shopping
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-md px-5 pb-32 pt-36 text-center md:pt-44">
        <p className="text-sm text-muted-foreground">Loading your order…</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-md px-5 pb-32 pt-36 text-center md:pt-44">
        <p className="eyebrow">Order</p>
        <h1 className="mt-4 font-display text-4xl">Could not load your order</h1>
        <p className="mt-3 text-sm text-muted-foreground">{error ?? "Order not found"}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className={primaryActionClass}
          >
            Try again
          </button>
          <Link to="/account" className={secondaryActionClass}>
            View My Orders
          </Link>
        </div>
      </div>
    );
  }

  if (order.paymentMethod === "online" && order.paymentStatus !== "paid") {
    return (
      <div className="mx-auto max-w-lg px-5 pb-32 pt-36 text-center md:pt-44">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full border border-gold/50 bg-gold/10">
          <Clock3 className="size-8 text-gold" />
        </span>
        <p className="eyebrow mt-6">Order {order.orderNumber}</p>
        <h1 className="mt-4 font-display text-[clamp(2rem,5vw,3.5rem)] leading-none">
          Payment pending
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          Your order is saved, but the online payment was not completed. You can find it in My
          Orders.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <Link to="/account" className={primaryActionClass}>
            View My Orders
          </Link>
          <Link to="/shop" className={secondaryActionClass}>
            Continue shopping
          </Link>
        </div>
      </div>
    );
  }

  const successMessage =
    order.paymentMethod === "online"
      ? `Payment received — your order is confirmed. We'll contact you at ${user.email} with delivery updates.`
      : `Your order has been placed. Keep ${formatPrice(order.total)} ready in cash at delivery — we'll contact you at ${user.email} with updates.`;
  const address = order.shippingAddress;
  const itemCount = order.items.reduce((sum, item) => sum + item.qty, 0);

  return (
    <div className="mx-auto max-w-[1200px] px-5 pb-32 pt-28 md:px-10 md:pt-36">
      <div className="text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full border border-gold/50 bg-gold/10">
          <CheckCircle2 className="size-8 text-gold" />
        </span>
        <p className="eyebrow mt-6">Thank you for your order</p>
        <h1 className="mt-4 font-display text-[clamp(2.2rem,5vw,4rem)] leading-none">
          Order successful
        </h1>
        <p className="mx-auto mt-4 max-w-xl break-words text-sm leading-relaxed text-muted-foreground">
          {successMessage}
        </p>
        <p className="mt-5 inline-flex max-w-full flex-wrap items-center justify-center gap-2 border border-gold/50 px-4 py-1.5 text-[11px] uppercase tracking-[0.25em] text-gold">
          Order {order.orderNumber}
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
        <section className="min-w-0 border border-border">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
            <h2 className="font-display text-sm uppercase tracking-[0.25em]">
              Items ({itemCount})
            </h2>
            <span className="text-xs text-muted-foreground">
              {formatOrderDate(order.createdAt)}
            </span>
          </header>

          <div className="divide-y divide-border px-5">
            {order.items.map((item, index) => (
              <div
                key={`${order.id}-${item.slug}-${item.size}-${item.color}-${index}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4 sm:flex-nowrap"
              >
                {item.image ? (
                  <img
                    src={item.image}
                    alt={item.name}
                    loading="lazy"
                    className="h-20 w-16 shrink-0 object-cover"
                  />
                ) : (
                  <div className="h-20 w-16 shrink-0 bg-foreground/5" />
                )}
                <div className="min-w-[7rem] flex-1">
                  <p className="truncate font-display text-sm">{item.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.color} · Size {item.size} · Qty {item.qty}
                  </p>
                </div>
                <div className="ml-auto flex shrink-0 flex-col items-end gap-2 text-right sm:ml-0">
                  <span className="font-display text-sm">{formatPrice(item.price * item.qty)}</span>
                  <InvoiceDownloadButton
                    orderId={order.id}
                    orderNumber={order.orderNumber}
                    itemIndex={index}
                    itemSlug={item.slug}
                    itemName={item.name}
                  />
                </div>
              </div>
            ))}
          </div>

          <dl className="space-y-2 border-t border-border px-5 py-5 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <dt>Subtotal</dt>
              <dd>{formatPrice(order.subtotal)}</dd>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-gold">
                <dt>Discount{order.couponCode ? ` (${order.couponCode})` : ""}</dt>
                <dd>−{formatPrice(order.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between text-muted-foreground">
              <dt>Shipping</dt>
              <dd>{order.shippingFee > 0 ? formatPrice(order.shippingFee) : "Complimentary"}</dd>
            </div>
            <div className="flex justify-between border-t border-border pt-3 font-display text-base">
              <dt>Total</dt>
              <dd>{formatPrice(order.total)}</dd>
            </div>
          </dl>
        </section>

        <div className="min-w-0 space-y-6">
          <section className="border border-border bg-surface-2 p-5 sm:p-6">
            <p className="eyebrow">Payment</p>
            <p className="mt-3 font-display text-lg text-gold">{formatPayment(order)}</p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {order.paymentMethod === "online"
                ? "Your payment was received securely via Razorpay."
                : "Pay in cash to the delivery partner when your order arrives."}
            </p>
          </section>

          <section className="border border-border p-5 sm:p-6">
            <p className="eyebrow">Delivery address</p>
            <p className="mt-3 break-words text-sm">{address.fullName}</p>
            <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
              {[
                address.line1,
                address.line2,
                address.city,
                address.state,
                address.pincode,
                address.country,
              ]
                .filter(Boolean)
                .join(", ")}
            </p>
            {address.phone && <p className="mt-2 text-xs text-muted-foreground">{address.phone}</p>}
          </section>
        </div>
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
        <Link to="/account" className={primaryActionClass}>
          View My Orders
        </Link>
        <Link to="/shop" className={secondaryActionClass}>
          Continue shopping
        </Link>
      </div>
    </div>
  );
}
