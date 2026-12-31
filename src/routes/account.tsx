import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Check, Loader2, Package, X } from "lucide-react";
import { GoogleSignInButton } from "@/components/site/GoogleSignInButton";
import { useAuth } from "@/store/auth";
import { shopConfig } from "@/config/shop.config";
import {
  canCustomerCancelOrder,
  cancelMyOrder,
  fetchMyOrders,
  getOrderDeliveryDate,
  type OrderRecord,
} from "@/lib/orders";
import { formatPrice } from "@/lib/products";
import { InvoiceDownloadButton } from "@/components/site/InvoiceDownloadButton";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/account")({
  head: () => ({
    meta: [
      { title: `Account — ${shopConfig.shopName}` },
      {
        name: "description",
        content: `Sign in to your ${shopConfig.shopName} account to view your orders.`,
      },
      { property: "og:title", content: `Account — ${shopConfig.shopName}` },
      { property: "og:description", content: "View your orders." },
      { property: "og:url", content: "/account" },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "/account" }],
  }),
  component: Account,
});

type AuthMode = "login" | "register" | "forgot";
type FormValues = { name?: string; email: string; password?: string };

const inputClass =
  "mt-3 w-full border-b border-border bg-transparent py-3 text-sm outline-none focus:border-gold";

function Account() {
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const login = useAuth((s) => s.login);
  const registerUser = useAuth((s) => s.register);
  const loginWithGoogle = useAuth((s) => s.loginWithGoogle);
  const navigate = useNavigate();

  const [mode, setMode] = useState<AuthMode>("login");
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>();

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setFormError(null);
    reset();
  };

  if (!token || !user) {
    const handleGoogleCredential = async (credential: string) => {
      setFormError(null);
      try {
        const signedInUser = await loginWithGoogle(credential);
        toast.success(`Welcome, ${signedInUser.name.split(" ")[0]}.`);
        await navigate({ to: "/", replace: true });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Google sign-in failed";
        setFormError(message);
        toast.error(message);
      }
    };

    const onSubmit = handleSubmit(async (values) => {
      setFormError(null);
      try {
        if (mode === "forgot") {
          toast.info("Password reset isn't automated yet — message us on WhatsApp for help.");
          switchMode("login");
          return;
        }
        if (mode === "login") {
          const signedInUser = await login(values.email.trim(), values.password ?? "");
          toast.success(`Welcome back, ${signedInUser.name.split(" ")[0]}.`);
        } else {
          const createdUser = await registerUser(
            (values.name ?? "").trim(),
            values.email.trim(),
            values.password ?? "",
          );
          toast.success(`Welcome to ${shopConfig.shopName}, ${createdUser.name.split(" ")[0]}.`);
        }
        await navigate({ to: "/", replace: true });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Something went wrong";
        setFormError(message);
        toast.error(message);
      }
    });

    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 pb-44 pt-28 md:py-32">
        <div>
          <p className="eyebrow">
            {mode === "login" ? "Welcome back" : mode === "register" ? "Join the house" : "Recover"}
          </p>
          <h1 className="mt-4 font-display text-5xl">
            {mode === "login"
              ? "Sign in"
              : mode === "register"
                ? "Create account"
                : "Reset password"}
          </h1>

          <form className="mt-10 space-y-6" onSubmit={onSubmit} noValidate>
            {mode === "register" && (
              <div>
                <label htmlFor="name" className="eyebrow">
                  Full name
                </label>
                <input
                  id="name"
                  autoComplete="name"
                  {...register("name", {
                    required: "Name is required",
                    validate: (v) => (v && v.trim().length > 0) || "Name is required",
                  })}
                  className={inputClass}
                />
                {errors.name && (
                  <p className="mt-2 text-xs text-destructive">{errors.name.message}</p>
                )}
              </div>
            )}

            <div>
              <label htmlFor="email" className="eyebrow">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                {...register("email", {
                  required: "Email is required",
                  pattern: {
                    value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                    message: "Enter a valid email address",
                  },
                })}
                className={inputClass}
              />
              {errors.email && (
                <p className="mt-2 text-xs text-destructive">{errors.email.message}</p>
              )}
            </div>

            {mode !== "forgot" && (
              <div>
                <label htmlFor="password" className="eyebrow">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  {...register("password", {
                    required: "Password is required",
                    minLength: { value: 6, message: "Minimum 6 characters" },
                  })}
                  className={inputClass}
                />
                {errors.password && (
                  <p className="mt-2 text-xs text-destructive">{errors.password.message}</p>
                )}
              </div>
            )}

            {formError && (
              <p
                role="alert"
                className="border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive"
              >
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-foreground py-4 font-display text-[0.7rem] uppercase tracking-[0.3em] text-background transition-colors hover:bg-gold disabled:opacity-50"
            >
              {isSubmitting
                ? "One moment…"
                : mode === "forgot"
                  ? "Send reset link"
                  : mode === "login"
                    ? "Sign in"
                    : "Create account"}
            </button>
          </form>

          {mode !== "forgot" && (
            <GoogleSignInButton
              disabled={isSubmitting}
              onCredential={handleGoogleCredential}
              onError={(message) => {
                setFormError(message);
                toast.error(message);
              }}
            />
          )}

          <div className="mt-8 flex flex-wrap gap-6 text-[11px] uppercase tracking-widest text-muted-foreground">
            {mode !== "login" && (
              <button type="button" onClick={() => switchMode("login")} className="hover:text-gold">
                Sign in
              </button>
            )}
            {mode !== "register" && (
              <button
                type="button"
                onClick={() => switchMode("register")}
                className="hover:text-gold"
              >
                Create account
              </button>
            )}
            {mode !== "forgot" && (
              <button type="button" onClick={() => switchMode("forgot")} className="hover:text-gold">
                Forgot password
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1400px] px-5 pb-32 pt-32 md:px-10 md:pt-40">
      <div>
        <p className="eyebrow">Account</p>
        <h1 className="mt-4 font-display text-[clamp(2rem,5vw,4rem)]">My Orders</h1>
      </div>

      <div className="mt-10">
        <OrdersPanel />
      </div>
    </div>
  );
}

function formatOrderDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const ORDER_STATUS_STEPS = [
  { key: "confirmed", label: "Confirmed" },
  { key: "processing", label: "Processing" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
] as const;

function normalizeOrderStatus(status?: string) {
  const value = String(status ?? "").trim().toLowerCase();
  if (!value || value === "pending") return "confirmed";
  return value;
}

function orderStatusLabel(status?: string) {
  const value = normalizeOrderStatus(status);
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function OrderStatusSlider({ order }: { order: OrderRecord }) {
  const status = order.status;
  const normalized = normalizeOrderStatus(status);
  const isCancelled = normalized === "cancelled";
  const currentIndex = ORDER_STATUS_STEPS.findIndex((step) => step.key === normalized);
  const activeIndex = currentIndex === -1 ? 0 : currentIndex;
  // For the default (confirmed) state, show the golden progress slide pushed
  // ahead towards "Processing" so customers see their order is in progress.
  const isDefaultStage = normalized === "confirmed";
  const visualProgressIndex = Math.min(
    activeIndex + (isDefaultStage ? 0.5 : 0),
    ORDER_STATUS_STEPS.length - 1,
  );

  return (
    <div className="border-t border-border px-5 py-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Order progress
        </p>
        <span
          className={cn(
            "text-[10px] uppercase tracking-[0.2em]",
            isCancelled ? "text-rose-400" : "text-gold",
          )}
        >
          {orderStatusLabel(status)}
        </span>
      </div>

      {!isCancelled && order.deliveryDelayNote && (
        <div className="mt-3 border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
          <p className="text-[10px] uppercase tracking-[0.2em] text-amber-300">
            Late delivery note
          </p>
          <p className="mt-1 break-words">{order.deliveryDelayNote}</p>
        </div>
      )}

      {isCancelled ? (
        <div className="mt-3 space-y-2 text-xs text-muted-foreground">
          {order.cancellationNote ? (
            <p className="break-words">
              <span className="text-[10px] uppercase tracking-widest">Reason: </span>
              <span className="text-foreground">{order.cancellationNote}</span>
            </p>
          ) : (
            <p>This order has been cancelled. Please contact us if you have any questions.</p>
          )}
          {order.paymentMethod === "online" && (
            <p className="break-words">
              <span className="text-[10px] uppercase tracking-widest">Refund: </span>
              {order.paymentStatus === "refunded" ? (
                <span className="text-gold">
                  {formatPrice(order.total)} refunded to your original payment method
                  {order.refundScreenshot ? " — payment screenshot attached below" : ""}
                </span>
              ) : order.paymentStatus === "paid" ? (
                <span className="text-gold">
                  Take your refund by calling:{" "}
                  <a
                    href={`tel:${shopConfig.phoneHref}`}
                    className="underline underline-offset-4 hover:text-foreground"
                  >
                    {shopConfig.phone}
                  </a>
                </span>
              ) : (
                <span className="text-foreground">
                  {order.paymentStatus === "failed"
                    ? "Payment failed — no amount was captured"
                    : "No payment was captured for this order"}
                </span>
              )}
            </p>
          )}
        </div>
      ) : (
        <div className="relative mt-5">
          <div className="absolute left-[12.5%] right-[12.5%] top-2 h-px bg-border" />
          <div
            className="absolute left-[12.5%] top-2 h-px bg-gold transition-all duration-500"
            style={{
              width: `${(visualProgressIndex / (ORDER_STATUS_STEPS.length - 1)) * 75}%`,
            }}
          />
          <ol className="relative grid grid-cols-4 gap-1">
            {ORDER_STATUS_STEPS.map((step, index) => {
              const done = index <= activeIndex;
              const current = index === activeIndex;
              const inProgress = isDefaultStage && index === activeIndex + 1;
              return (
                <li key={step.key} className="flex flex-col items-center gap-2 text-center">
                  <span
                    className={cn(
                      "flex size-4 items-center justify-center rounded-full border transition-colors",
                      done
                        ? "border-gold bg-gold"
                        : inProgress
                          ? "animate-pulse border-gold bg-gold/20"
                          : "border-border bg-background",
                      (current || inProgress) &&
                        "ring-2 ring-gold/30 ring-offset-2 ring-offset-background",
                    )}
                  >
                    {done && <Check className="size-2.5 text-background" />}
                  </span>
                  <span
                    className={cn(
                      "text-[9px] uppercase tracking-[0.12em] transition-colors sm:text-[10px] sm:tracking-[0.16em]",
                      current
                        ? "text-gold"
                        : inProgress
                          ? "text-gold/80"
                          : done
                            ? "text-foreground"
                            : "text-muted-foreground",
                    )}
                  >
                    {step.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {order.refundScreenshot && (
        <div className="mt-4 border border-gold/30 bg-gold/5 p-3">
          <p className="text-[10px] uppercase tracking-[0.2em] text-gold">
            Refund payment screenshot
          </p>
          <a
            href={order.refundScreenshot}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-2 inline-block"
          >
            <img
              src={order.refundScreenshot}
              alt="Refund payment screenshot"
              loading="lazy"
              className="max-h-64 w-auto max-w-full border border-border object-contain"
            />
          </a>
          <p className="mt-2 text-[10px] text-muted-foreground">
            Uploaded by our team as proof of your refund.
          </p>
        </div>
      )}
    </div>
  );
}

function CustomerCancelOrderDialog({
  order,
  token,
  onClose,
  onCancelled,
}: {
  order: OrderRecord;
  token: string;
  onClose: () => void;
  onCancelled: (order: OrderRecord) => void;
}) {
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsOnlineRefund = order.paymentMethod === "online" && order.paymentStatus === "paid";

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, submitting]);

  const handleSubmit = async () => {
    const trimmedNote = note.trim();
    if (!trimmedNote) {
      setError("Please write a cancellation note before cancelling this order.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const updated = await cancelMyOrder(token, order.id, trimmedNote);
      toast.success(`Order ${updated.orderNumber} cancelled`);
      onCancelled(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not cancel this order";
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-[130] flex items-start justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Cancel order ${order.orderNumber}`}
        className="my-4 w-full max-w-lg border border-border bg-background shadow-lux md:my-12"
      >
        <header className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <p className="eyebrow text-rose-400">Cancel order</p>
            <h2 className="mt-1 truncate font-display text-xl">{order.orderNumber}</h2>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Total {formatPrice(order.total)} ·{" "}
              {order.paymentMethod === "online" ? "Online payment" : "Cash on delivery"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close cancel order dialog"
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center border border-border text-muted-foreground transition-colors hover:border-gold hover:text-gold disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="space-y-5 p-5">
          <div>
            <label
              htmlFor={`customer-cancellation-note-${order.id}`}
              className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground"
            >
              Cancellation note *
            </label>
            <textarea
              id={`customer-cancellation-note-${order.id}`}
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Tell us why you want to cancel this order..."
              disabled={submitting}
              className="mt-2 w-full border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-gold disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          {order.status === "delivered" && (
            <p className="border border-border bg-surface-2/40 px-3 py-2.5 text-xs text-muted-foreground">
              Delivered orders can be cancelled within 7 days of delivery under our 7-day refund
              policy.
            </p>
          )}

          {needsOnlineRefund && (
            <p className="border border-gold/40 bg-gold/10 px-3 py-2.5 text-xs text-gold">
              Take your refund by calling:{" "}
              <a
                href={`tel:${shopConfig.phoneHref}`}
                className="font-semibold underline underline-offset-4 hover:text-foreground"
              >
                {shopConfig.phone}
              </a>
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive"
            >
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={submitting || !note.trim()}
              className="inline-flex cursor-pointer items-center gap-2 bg-destructive px-5 py-2.5 font-display text-[0.65rem] uppercase tracking-[0.25em] text-white transition-colors hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && <Loader2 className="size-3.5 animate-spin" />}
              {submitting ? "Cancelling..." : "Cancel order"}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="inline-flex cursor-pointer items-center justify-center border border-border px-4 py-2.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:border-gold hover:text-gold disabled:cursor-not-allowed disabled:opacity-50"
            >
              Keep order
            </button>
          </div>
        </div>
      </div>
    </div>
  );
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

function OrdersPanel() {
  const token = useAuth((s) => s.token);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<OrderRecord | null>(null);

  const loadOrders = useCallback(async () => {
    if (!token) {
      setOrders([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await fetchMyOrders(token);
      setOrders(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load orders");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    // Never keep showing a previous account's orders while switching sessions.
    setOrders([]);
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    const onUpdated = () => {
      void loadOrders();
    };
    window.addEventListener("k2:orders-updated", onUpdated);
    return () => window.removeEventListener("k2:orders-updated", onUpdated);
  }, [loadOrders]);

  // Silently refresh statuses so admin-side status changes show up here
  // without disrupting the page with a loading state.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const refresh = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const list = await fetchMyOrders(token);
        if (!cancelled) setOrders(list);
      } catch {
        // Ignore background refresh failures.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = window.setInterval(() => void refresh(), 15000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [token]);

  if (loading) {
    return (
      <div className="border border-border px-6 py-14 text-center text-sm text-muted-foreground">
        Loading orders…
      </div>
    );
  }

  if (error) {
    return (
      <div className="border border-border px-6 py-14 text-center">
        <p className="font-display text-2xl">Could not load orders</p>
        <p className="mt-2 text-sm text-muted-foreground">{error}</p>
        <button
          type="button"
          onClick={() => void loadOrders()}
          className="mt-6 border border-gold px-6 py-3 font-display text-[0.7rem] uppercase tracking-[0.3em] text-gold transition-colors hover:bg-gold hover:text-background"
        >
          Try again
        </button>
      </div>
    );
  }

  if (orders.length === 0) return <EmptyOrders />;

  return (
    <div className="space-y-6">
      {orders.map((order) => (
        <article key={order.id} className="border border-border">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <p className="font-display text-sm tracking-widest">{order.orderNumber}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Ordered {formatOrderDate(order.createdAt)}
              </p>
              {order.status !== "cancelled" && (
                <p className="mt-1 text-xs text-gold">
                  Delivery by {formatOrderDate(getOrderDeliveryDate(order).toISOString())}
                </p>
              )}
            </div>
            <span className="border border-gold/50 px-3 py-1 text-[10px] uppercase tracking-widest text-gold">
              {orderStatusLabel(order.status)}
            </span>
          </header>

          <div className="divide-y divide-border px-5">
            {order.items.map((item, index) => (
              <div
                key={`${order.id}-${item.slug}-${item.size}-${item.color}-${index}`}
                className="flex items-center gap-4 py-4"
              >
                {item.image ? (
                  <img
                    src={item.image}
                    alt={item.name}
                    loading="lazy"
                    className="h-16 w-12 shrink-0 object-cover"
                  />
                ) : (
                  <div className="h-16 w-12 shrink-0 bg-foreground/5" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm">{item.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.color} · Size {item.size} · Qty {item.qty}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2 text-right">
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

          <OrderStatusSlider order={order} />

          <footer className="flex flex-wrap items-end justify-between gap-4 border-t border-border px-5 py-4 text-sm">
            <div className="text-xs text-muted-foreground">
              <p className="text-[10px] uppercase tracking-widest">Delivery address</p>
              <p className="mt-1 max-w-xs">
                {[
                  order.shippingAddress.fullName,
                  order.shippingAddress.line1,
                  order.shippingAddress.line2,
                  order.shippingAddress.city,
                  order.shippingAddress.state,
                  order.shippingAddress.pincode,
                  order.shippingAddress.country,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
              <p className="mt-3 text-[10px] uppercase tracking-widest text-muted-foreground">
                Payment · <span className="text-gold">{formatPayment(order)}</span>
              </p>
            </div>
            <div className="flex flex-col items-end gap-3 text-right">
              <div>
                {order.discount > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Discount{order.couponCode ? ` (${order.couponCode})` : ""}: −
                    {formatPrice(order.discount)}
                  </p>
                )}
                <p className="font-display text-base">Total {formatPrice(order.total)}</p>
              </div>
              {canCustomerCancelOrder(order) && (
                <div className="flex flex-col items-end gap-1">
                  <button
                    type="button"
                    onClick={() => setCancelTarget(order)}
                    className="inline-flex cursor-pointer items-center gap-2 border border-rose-400/50 px-4 py-2 font-display text-[0.65rem] uppercase tracking-[0.2em] text-rose-400 transition-colors hover:bg-rose-400/10"
                  >
                    Cancel order
                  </button>
                  {order.status === "delivered" && (
                    <span className="text-[10px] text-muted-foreground">
                      7-day cancellation window
                    </span>
                  )}
                </div>
              )}
            </div>
          </footer>
        </article>
      ))}

      {cancelTarget && token && (
        <CustomerCancelOrderDialog
          key={cancelTarget.id}
          order={cancelTarget}
          token={token}
          onClose={() => setCancelTarget(null)}
          onCancelled={(updated) => {
            setOrders((list) => list.map((item) => (item.id === updated.id ? updated : item)));
            setCancelTarget(null);
          }}
        />
      )}
    </div>
  );
}

function EmptyOrders() {
  return (
    <div className="border border-border px-6 py-14 text-center">
      <Package className="mx-auto size-8 text-gold" />
      <p className="mt-4 font-display text-2xl">No orders yet</p>
      <p className="mt-2 text-sm text-muted-foreground">
        Your orders will appear here once you place one.
      </p>
      <Link
        to="/shop"
        className="mt-6 inline-block bg-foreground px-6 py-3 font-display text-[0.7rem] uppercase tracking-[0.3em] text-background transition-colors hover:bg-gold"
      >
        Explore the collection
      </Link>
    </div>
  );
}
