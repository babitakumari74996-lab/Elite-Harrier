import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from "react";
import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  ImageOff,
  IndianRupee,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Save,
  Search,
  Trash2,
  TriangleAlert,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteOrderRecord,
  deliveryDateInputValue,
  fetchAllOrders,
  getOrderDeliveryDate,
  updateOrderRecord,
  type AdminOrderRecord,
  type OrderItem,
  type OrderStatus,
  type PaymentStatus,
} from "@/lib/orders";
import { fetchAdminProducts, uploadProductImage } from "@/lib/catalog";
import { formatPrice, getProduct as getFallbackProduct, type Product } from "@/lib/products";
import { cn } from "@/lib/utils";

const ORDER_STATUS_OPTIONS: { value: OrderStatus; label: string }[] = [
  { value: "confirmed", label: "Confirmed" },
  { value: "processing", label: "Processing" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

const ORDER_STATUS_RANK: Record<string, number> = {
  pending: 0,
  confirmed: 0,
  processing: 1,
  shipped: 2,
  delivered: 3,
};

function isOrderStatusOptionDisabled(current: string, option: OrderStatus) {
  const currentStatus = String(current || "pending").toLowerCase();
  if (currentStatus === "cancelled") return option !== "cancelled";
  if (option === "cancelled") return currentStatus === "delivered";
  const currentRank = ORDER_STATUS_RANK[currentStatus] ?? 0;
  const optionRank = ORDER_STATUS_RANK[option] ?? 0;
  // Only the current step and the immediate next step can be selected.
  return optionRank < currentRank || optionRank > currentRank + 1;
}

const PAYMENT_STATUS_OPTIONS: { value: PaymentStatus; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "paid", label: "Paid" },
  { value: "failed", label: "Failed" },
  { value: "refunded", label: "Refunded" },
];

const inputClass =
  "mt-2 w-full border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-gold";
const smallButtonClass =
  "inline-flex cursor-pointer items-center justify-center gap-2 border border-border px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-foreground transition-colors hover:border-gold hover:text-gold disabled:cursor-not-allowed disabled:opacity-50";

function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : "Something went wrong";
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || "";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateOnly(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function statusLabel(status: string) {
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : "Pending";
}

function paymentMethodLabel(method?: string) {
  return method === "online" ? "Online payment" : "Cash on delivery";
}

function itemCount(order: AdminOrderRecord) {
  return order.items.reduce((sum, item) => sum + Number(item.qty || 0), 0);
}

function needsRefundScreenshot(order: AdminOrderRecord) {
  return (
    order.status === "cancelled" &&
    order.paymentMethod === "online" &&
    order.paymentStatus === "paid" &&
    !order.refundScreenshot
  );
}



function avatarSrc(src?: string) {
  const value = src?.trim();
  if (!value) return "";
  if (value.startsWith("/") || value.startsWith("data:")) return value;
  try {
    const url = new URL(value);
    if (/(^|\.)googleusercontent\.com$/i.test(url.hostname)) {
      return `/api/avatar?url=${encodeURIComponent(value)}`;
    }
  } catch {
    // Not a valid absolute URL — use as-is.
  }
  return value;
}

function CustomerAvatar({ name, src }: { name: string; src?: string }) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = avatarSrc(src);
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?";
  return (
    <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-gold/40 bg-surface-2 font-display text-sm text-gold">
      {resolvedSrc && !failed ? (
        <img
          src={resolvedSrc}
          alt={name}
          referrerPolicy="no-referrer"
          className="size-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        initials
      )}
    </span>
  );
}

function SummaryCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="border border-border bg-surface-2/40 p-4 md:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
        <span className="text-gold">{icon}</span>
      </div>
      <p className="mt-3 break-words font-display text-2xl leading-tight">{value}</p>
      {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function AdminOrdersTab({ token }: { token: string }) {
  const [orders, setOrders] = useState<AdminOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [productItem, setProductItem] = useState<OrderItem | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<AdminOrderRecord | null>(null);
  const [refundTarget, setRefundTarget] = useState<AdminOrderRecord | null>(null);
  const [dateTarget, setDateTarget] = useState<AdminOrderRecord | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setOrders(await fetchAllOrders(token));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const stats = useMemo(() => {
    const liveOrders = orders.filter((order) => order.status !== "cancelled");
    const revenue = liveOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
    const pending = orders.filter((order) =>
      ["pending", "confirmed", "processing"].includes(order.status),
    ).length;
    const delivered = orders.filter((order) => order.status === "delivered").length;
    return { total: orders.length, revenue, pending, delivered };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== "all" && order.status !== statusFilter) return false;
      if (
        paymentFilter !== "all" &&
        (order.paymentStatus || "pending") !== paymentFilter
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        order.orderNumber,
        order.customer?.name,
        order.customer?.email,
        order.customer?.phone,
        order.shippingAddress?.fullName,
        order.shippingAddress?.phone,
        order.shippingAddress?.city,
        ...order.items.map((item) => item.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [orders, search, statusFilter, paymentFilter]);

  const selectedOrder = selectedId
    ? orders.find((order) => order.id === selectedId) ?? null
    : null;

  const handleQuickStatusChange = async (order: AdminOrderRecord, nextStatus: OrderStatus) => {
    if (nextStatus === order.status || updatingStatusId) return;
    setUpdatingStatusId(order.id);
    try {
      const updated = await updateOrderRecord(token, order.id, { status: nextStatus });
      setOrders((list) => list.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(`Order ${updated.orderNumber} marked ${statusLabel(updated.status)}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const filtersActive = Boolean(search.trim()) || statusFilter !== "all" || paymentFilter !== "all";

  return (
    <div>
      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryCard
          label="Total orders"
          value={String(stats.total)}
          hint="All time orders"
          icon={<ClipboardList className="size-4" />}
        />
        <SummaryCard
          label="Revenue"
          value={formatPrice(stats.revenue)}
          hint="Excludes cancelled orders"
          icon={<IndianRupee className="size-4" />}
        />
        <SummaryCard
          label="In progress"
          value={String(stats.pending)}
          hint="Pending, confirmed & processing"
          icon={<Clock className="size-4" />}
        />
        <SummaryCard
          label="Delivered"
          value={String(stats.delivered)}
          hint="Completed deliveries"
          icon={<CheckCircle2 className="size-4" />}
        />
      </div>

      {/* Toolbar */}
      <div className="mt-6 flex flex-col gap-3 border border-border bg-surface-2/40 p-4 lg:flex-row lg:items-center">
        <div className="relative lg:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order no., customer, phone or product..."
            aria-label="Search orders"
            className="w-full border border-border bg-background py-2.5 pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus:border-gold"
          />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
          <select
            id="admin-order-status-filter"
            aria-label="Filter by order status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-border bg-background px-3 py-2.5 text-xs uppercase tracking-wider outline-none focus:border-gold"
          >
            <option value="all">All statuses</option>
            {ORDER_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            id="admin-order-payment-filter"
            aria-label="Filter by payment status"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="border border-border bg-background px-3 py-2.5 text-xs uppercase tracking-wider outline-none focus:border-gold"
          >
            <option value="all">All payments</option>
            {PAYMENT_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => void loadOrders()}
          disabled={loading}
          className={smallButtonClass}
        >
          {loading ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <RefreshCw className="size-3.5" />
          )}
          Refresh
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-4 border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive"
        >
          {error}
        </p>
      )}

      {/* Orders list */}
      <div className="mt-6">
        {loading && orders.length === 0 ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="shimmer h-32 w-full" />
            ))}
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="border border-dashed border-border py-20 text-center">
            <p className="font-display text-2xl">
              {orders.length === 0 ? "No orders yet" : "No orders match these filters"}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {orders.length === 0
                ? "New customer orders will appear here automatically."
                : "Try clearing the search or switching filters."}
            </p>
            {filtersActive && orders.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                  setPaymentFilter("all");
                }}
                className="eyebrow lux-underline mt-6 cursor-pointer text-gold"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredOrders.map((order) => {
              const customerName =
                order.customer?.name || order.shippingAddress?.fullName || "Guest customer";
              const customerContact =
                order.customer?.email || order.customer?.phone || order.shippingAddress?.phone || "";
              return (
                <article
                  key={order.id}
                  className="border border-border bg-background/60 p-4 transition-colors hover:border-gold/40 sm:p-5"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <CustomerAvatar name={customerName} src={order.customer?.avatar} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedId(order.id)}
                            title="View order details"
                            className="cursor-pointer break-all text-left font-display text-sm tracking-wider transition-colors hover:text-gold"
                          >
                            {order.orderNumber}
                          </button>
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {formatDateTime(order.createdAt)} · {itemCount(order)} item
                          {itemCount(order) === 1 ? "" : "s"}
                        </p>
                        <p className="mt-2 break-words text-sm">
                          <span className="text-foreground">{customerName}</span>
                          {customerContact && (
                            <span className="text-muted-foreground"> · {customerContact}</span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex w-full items-center justify-between gap-4 border-t border-border pt-3 sm:w-auto sm:justify-start sm:border-0 sm:pt-0">
                      <div className="text-left sm:text-right">
                        <p className="font-display text-lg leading-none">
                          {formatPrice(order.total)}
                        </p>
                        <p className="mt-1 text-[10px] uppercase tracking-widest text-muted-foreground">
                          {order.paymentMethod === "online" ? "Online" : "COD"}
                        </p>
                      </div>
                      <select
                        aria-label={`Order status for ${order.orderNumber}`}
                        value={order.status === "pending" ? "confirmed" : order.status}
                        onChange={(e) => {
                          const nextStatus = e.target.value as OrderStatus;
                          if (nextStatus === "cancelled") {
                            setCancelTarget(order);
                            return;
                          }
                          void handleQuickStatusChange(order, nextStatus);
                        }}
                        disabled={updatingStatusId !== null}
                        className="min-w-[132px] cursor-pointer border border-gold/50 bg-background px-3 py-2.5 font-display text-[0.65rem] uppercase tracking-[0.2em] text-foreground outline-none transition-colors focus:border-gold disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {ORDER_STATUS_OPTIONS.map((option) => (
                          <option
                            key={option.value}
                            value={option.value}
                            disabled={isOrderStatusOptionDisabled(order.status, option.value)}
                          >
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mt-3 grid gap-2 border-t border-border pt-3 sm:flex sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-2">
                    {order.items.slice(0, 4).map((item, index) => (
                      <button
                        key={`${item.slug}-${index}`}
                        type="button"
                        onClick={() => setProductItem(item)}
                        aria-label={`View product details for ${item.name}`}
                        className="flex w-full min-w-0 cursor-pointer items-center gap-3 border border-border/70 bg-surface-2/30 p-2 text-left transition-colors hover:border-gold/50 sm:w-auto sm:border-0 sm:bg-transparent sm:p-0 sm:hover:border-transparent sm:hover:bg-transparent"
                      >
                        <div className="h-12 w-10 shrink-0 overflow-hidden border border-border bg-surface-2">
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.name}
                              className="size-full object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs text-foreground/90 sm:max-w-[150px] sm:text-[11px]">
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-[10px] text-muted-foreground">
                            {item.size} · {item.color} · ×{item.qty}
                          </p>
                        </div>
                        <span className="shrink-0 font-display text-xs sm:hidden">
                          {formatPrice(Number(item.price || 0) * Number(item.qty || 0))}
                        </span>
                      </button>
                    ))}
                    {order.items.length > 4 && (
                      <span className="text-[11px] text-muted-foreground">
                        +{order.items.length - 4} more
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                    <p className="text-[11px] text-muted-foreground">
                      Delivery by{" "}
                      <span className="text-gold">
                        {formatDateOnly(getOrderDeliveryDate(order))}
                      </span>
                      {order.deliveryDelayNote ? (
                        <span className="text-amber-300"> · Late: {order.deliveryDelayNote}</span>
                      ) : null}
                    </p>
                    {order.status !== "cancelled" && order.status !== "delivered" && (
                      <button
                        type="button"
                        onClick={() => setDateTarget(order)}
                        className={cn(
                          smallButtonClass,
                          "border-gold/50 text-gold hover:bg-gold/10",
                        )}
                      >
                        <Calendar className="size-3.5" /> Manage date
                      </button>
                    )}
                  </div>

                  {needsRefundScreenshot(order) && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                      <p className="text-[11px] text-rose-300">
                        Customer cancelled this paid online order — refund screenshot is pending.
                      </p>
                      <button
                        type="button"
                        onClick={() => setRefundTarget(order)}
                        className="inline-flex cursor-pointer items-center gap-2 border border-gold bg-gold/10 px-4 py-2 font-display text-[0.65rem] uppercase tracking-[0.2em] text-gold transition-colors hover:bg-gold hover:text-background"
                      >
                        <IndianRupee className="size-3.5" /> Refund
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {selectedOrder && (
        <OrderDetailModal
          key={selectedOrder.id}
          order={selectedOrder}
          token={token}
          onClose={() => setSelectedId(null)}
          onUpdated={(updated) => {
            setOrders((list) =>
              list.map((item) => (item.id === updated.id ? updated : item)),
            );
            void loadOrders();
          }}
          onDeleted={(id) => {
            setOrders((list) => list.filter((item) => item.id !== id));
            setSelectedId(null);
          }}
          onRequestCancel={(order) => setCancelTarget(order)}
        />
      )}

      {cancelTarget && (
        <CancelOrderDialog
          key={cancelTarget.id}
          order={cancelTarget}
          token={token}
          onClose={() => setCancelTarget(null)}
          onCancelled={(updated) => {
            setOrders((list) =>
              list.map((item) => (item.id === updated.id ? updated : item)),
            );
            setCancelTarget(null);
            setSelectedId(null);
          }}
        />
      )}

      {refundTarget && (
        <RefundOrderDialog
          key={refundTarget.id}
          order={refundTarget}
          token={token}
          onClose={() => setRefundTarget(null)}
          onRefunded={(updated) => {
            setOrders((list) =>
              list.map((item) => (item.id === updated.id ? updated : item)),
            );
            setRefundTarget(null);
          }}
        />
      )}

      {dateTarget && (
        <ManageDeliveryDateDialog
          key={dateTarget.id}
          order={dateTarget}
          token={token}
          onClose={() => setDateTarget(null)}
          onUpdated={(updated) => {
            setOrders((list) =>
              list.map((item) => (item.id === updated.id ? updated : item)),
            );
            setDateTarget(null);
          }}
        />
      )}

      {productItem && (
        <ProductDetailsModal
          key={`${productItem.slug}-${productItem.size}-${productItem.color}`}
          item={productItem}
          token={token}
          onClose={() => setProductItem(null)}
        />
      )}
    </div>
  );
}

function OrderDetailModal({
  order,
  token,
  onClose,
  onUpdated,
  onDeleted,
  onRequestCancel,
}: {
  order: AdminOrderRecord;
  token: string;
  onClose: () => void;
  onUpdated: (order: AdminOrderRecord) => void;
  onDeleted: (id: string) => void;
  onRequestCancel: (order: AdminOrderRecord) => void;
}) {
  const [status, setStatus] = useState<OrderStatus>(
    !order.status || order.status === "pending"
      ? "confirmed"
      : (order.status as OrderStatus),
  );
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(
    (order.paymentStatus as PaymentStatus) || "pending",
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [productItem, setProductItem] = useState<OrderItem | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !productItem && !saving && !deleting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, productItem, saving, deleting]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const updated = await updateOrderRecord(token, order.id, {
        status,
        paymentStatus,
      });
      toast.success(`Order ${updated.orderNumber} updated`);
      onUpdated(updated);
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      await deleteOrderRecord(token, order.id);
      toast.success(`Order ${order.orderNumber} deleted`);
      onDeleted(order.id);
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast.error(message);
      setDeleting(false);
    }
  };

  const customerName = order.customer?.name || order.shippingAddress?.fullName || "Guest customer";
  const customerEmail = order.customer?.email || "";
  const customerPhone = order.customer?.phone || order.shippingAddress?.phone || "";
  const address = order.shippingAddress;

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving && !deleting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Order ${order.orderNumber}`}
        className="my-4 w-full max-w-4xl border border-border bg-background shadow-lux md:my-8"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-background px-5 py-4 md:px-7">
          <div className="min-w-0">
            <p className="eyebrow text-gold">Order details</p>
            <h2 className="mt-1 truncate font-display text-2xl">{order.orderNumber}</h2>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Placed {formatDateTime(order.createdAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving || deleting}
            aria-label="Close order details"
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center border border-border text-muted-foreground transition-colors hover:border-gold hover:text-gold disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="space-y-7 p-5 md:p-7">
          {/* Customer & address */}
          <div className="grid gap-5 md:grid-cols-2">
            <section className="border border-border bg-surface-2/30 p-4">
              <p className="eyebrow text-gold">Customer</p>
              <p className="mt-3 font-display text-lg">{customerName}</p>
              <div className="mt-3 space-y-2 text-xs text-muted-foreground">
                {customerEmail && (
                  <p className="flex items-center gap-2 break-all">
                    <Mail className="size-3.5 shrink-0 text-gold" />
                    {customerEmail}
                  </p>
                )}
                {customerPhone && (
                  <p className="flex items-center gap-2">
                    <Phone className="size-3.5 shrink-0 text-gold" />
                    {customerPhone}
                  </p>
                )}
              </div>
            </section>

            <section className="border border-border bg-surface-2/30 p-4">
              <p className="eyebrow text-gold">Shipping address</p>
              <div className="mt-3 flex gap-2 text-xs leading-relaxed text-muted-foreground">
                <MapPin className="mt-0.5 size-3.5 shrink-0 text-gold" />
                <div>
                  <p className="text-foreground">{address?.fullName}</p>
                  <p>{address?.phone}</p>
                  <p>{address?.line1}</p>
                  {address?.line2 && <p>{address.line2}</p>}
                  <p>
                    {[address?.city, address?.state, address?.pincode].filter(Boolean).join(", ")}
                  </p>
                  <p>{address?.country || "India"}</p>
                </div>
              </div>
            </section>
          </div>

          {/* Items */}
          <section>
            <p className="eyebrow text-gold">Items ({itemCount(order)})</p>
            <div className="mt-3 divide-y divide-border border border-border">
              {order.items.map((item, index) => (
                <button
                  key={`${item.slug}-${index}`}
                  type="button"
                  onClick={() => setProductItem(item)}
                  aria-label={`View product details for ${item.name}`}
                  className="flex w-full cursor-pointer items-center gap-4 p-3 text-left transition-colors hover:bg-surface-2/40"
                >
                  <div className="h-16 w-12 shrink-0 overflow-hidden border border-border bg-surface-2">
                    {item.image ? (
                      <img src={item.image} alt={item.name} className="size-full object-cover" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-sm">{item.name}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Size {item.size} · {item.color} · Qty {item.qty}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-display text-sm">{formatPrice(item.price * item.qty)}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {formatPrice(item.price)} each
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Totals + payment */}
          <div className="grid gap-5 md:grid-cols-2">
            <section className="border border-border bg-surface-2/30 p-4">
              <p className="eyebrow text-gold">Payment summary</p>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd>{formatPrice(order.subtotal)}</dd>
                </div>
                {order.discount > 0 && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">
                      Discount{order.couponCode ? ` (${order.couponCode})` : ""}
                    </dt>
                    <dd className="text-emerald-300">−{formatPrice(order.discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Shipping</dt>
                  <dd>{order.shippingFee > 0 ? formatPrice(order.shippingFee) : "Complimentary"}</dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-border pt-2 font-display text-base">
                  <dt>Total</dt>
                  <dd>{formatPrice(order.total)}</dd>
                </div>
              </dl>
            </section>

            <section className="border border-border bg-surface-2/30 p-4">
              <p className="eyebrow text-gold">Payment</p>
              <div className="mt-3 space-y-2 text-xs">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground">Method:</span>
                  <span>{paymentMethodLabel(order.paymentMethod)}</span>
                </p>
                <p className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground">Status:</span>
                  <span className="text-foreground">
                    {statusLabel(order.paymentStatus || "pending")}
                  </span>
                </p>
                <p className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground">Order status:</span>
                  <span className="text-foreground">{statusLabel(order.status)}</span>
                </p>
                {order.razorpayPaymentId && (
                  <p className="break-all text-[10px] text-muted-foreground">
                    Razorpay payment: {order.razorpayPaymentId}
                  </p>
                )}
                {order.razorpayOrderId && (
                  <p className="break-all text-[10px] text-muted-foreground">
                    Razorpay order: {order.razorpayOrderId}
                  </p>
                )}
              </div>
            </section>
          </div>

          {order.status === "cancelled" && (
            <section className="border border-rose-400/30 bg-rose-400/5 p-4 text-xs">
              <p className="eyebrow text-rose-300">Cancellation</p>
              <p className="mt-2 break-words text-foreground">
                <span className="text-muted-foreground">Note: </span>
                {order.cancellationNote || "—"}
              </p>
              {order.paymentMethod === "online" && order.paymentStatus === "refunded" && (
                <p className="mt-1 break-words text-muted-foreground">
                  Refund: completed{order.refundId ? ` · Razorpay refund ${order.refundId}` : " via UPI"}
                  {order.refundScreenshot ? " · screenshot attached" : ""}
                </p>
              )}
              {order.refundScreenshot && (
                <a
                  href={order.refundScreenshot}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="mt-3 inline-block"
                >
                  <img
                    src={order.refundScreenshot}
                    alt="Refund payment screenshot"
                    className="max-h-48 border border-border object-contain"
                  />
                </a>
              )}
            </section>
          )}

          {/* Fulfilment controls */}
          <section className="border-t border-border pt-6">
            <p className="eyebrow text-gold">Manage order</p>
            <div className="mt-4 grid gap-5 md:grid-cols-2">
              <div>
                <label
                  htmlFor="admin-order-status"
                  className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground"
                >
                  Order status
                </label>
                <select
                  id="admin-order-status"
                  value={status}
                  onChange={(e) => {
                    const nextStatus = e.target.value as OrderStatus;
                    if (nextStatus === "cancelled") {
                      onRequestCancel(order);
                      return;
                    }
                    setStatus(nextStatus);
                  }}
                  className={inputClass}
                >
                  {ORDER_STATUS_OPTIONS.map((option) => (
                    <option
                      key={option.value}
                      value={option.value}
                      disabled={isOrderStatusOptionDisabled(order.status, option.value)}
                    >
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="admin-payment-status"
                  className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground"
                >
                  Payment status
                </label>
                <select
                  id="admin-payment-status"
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                  className={inputClass}
                >
                  {PAYMENT_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="mt-4 border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive"
              >
                {error}
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                id="admin-order-save"
                type="button"
                onClick={() => void handleSave()}
                disabled={saving || deleting}
                className="inline-flex cursor-pointer items-center gap-2 bg-gold px-6 py-3 font-display text-[0.7rem] uppercase tracking-[0.3em] text-background transition-colors hover:bg-gold/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )}
                {saving ? "Saving..." : "Save changes"}
              </button>
              <button
                type="button"
                onClick={onClose}
                disabled={saving || deleting}
                className={smallButtonClass}
              >
                Close
              </button>

              <div className="ml-auto flex flex-wrap items-center gap-2">
                {confirmDelete ? (
                  <>
                    <span className="text-[11px] text-destructive">
                      Delete this order permanently?
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDelete()}
                      disabled={deleting || saving}
                      className="inline-flex cursor-pointer items-center gap-2 border border-destructive bg-destructive/15 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-destructive transition-colors hover:bg-destructive/25 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {deleting && <Loader2 className="size-3.5 animate-spin" />}
                      {deleting ? "Deleting..." : "Confirm delete"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      disabled={deleting}
                      className={smallButtonClass}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    disabled={saving || deleting}
                    className={cn(
                      smallButtonClass,
                      "hover:border-destructive hover:text-destructive",
                    )}
                  >
                    <Trash2 className="size-3.5" /> Delete order
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      {productItem && (
        <ProductDetailsModal
          key={`${productItem.slug}-${productItem.size}-${productItem.color}`}
          item={productItem}
          token={token}
          onClose={() => setProductItem(null)}
        />
      )}
    </div>
  );
}

function CancelOrderDialog({
  order,
  token,
  onClose,
  onCancelled,
}: {
  order: AdminOrderRecord;
  token: string;
  onClose: () => void;
  onCancelled: (order: AdminOrderRecord) => void;
}) {
  const [note, setNote] = useState("");
  const [screenshot, setScreenshot] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isOnline = order.paymentMethod === "online";
  const needsManualRefund = isOnline && order.paymentStatus === "paid";

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting && !uploading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, submitting, uploading]);

  const handleScreenshotFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const url = await uploadProductImage(token, file);
      setScreenshot(url);
      toast.success("Payment screenshot uploaded");
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setUploading(false);
    }
  };

  const handleConfirm = async () => {
    const trimmedNote = note.trim();
    if (!trimmedNote) {
      setError("Cancellation note is required — customer will see this note.");
      return;
    }
    if (!screenshot) {
      setError("Please upload the payment/refund screenshot before cancelling this order.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const updated = await updateOrderRecord(token, order.id, {
        status: "cancelled",
        cancellationNote: trimmedNote,
        ...(screenshot ? { refundScreenshot: screenshot } : {}),
      });
      toast.success(
        updated.paymentStatus === "refunded"
          ? `Order ${updated.orderNumber} cancelled — refund screenshot saved for customer`
          : `Order ${updated.orderNumber} cancelled`,
      );
      onCancelled(updated);
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const customerName = order.customer?.name || order.shippingAddress?.fullName || "Customer";

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-[130] flex items-start justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting && !uploading) onClose();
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
            <p className="eyebrow text-rose-300">Cancel order</p>
            <h2 className="mt-1 truncate font-display text-xl">{order.orderNumber}</h2>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {customerName} · {formatPrice(order.total)} ·{" "}
              {isOnline ? "Online payment" : "Cash on delivery"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting || uploading}
            aria-label="Close cancel order dialog"
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center border border-border text-muted-foreground transition-colors hover:border-gold hover:text-gold disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="space-y-5 p-5">
          <div>
            <label
              htmlFor="admin-cancellation-note"
              className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground"
            >
              Cancellation note for customer *
            </label>
            <textarea
              id="admin-cancellation-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Explain why this order is being cancelled..."
              disabled={submitting}
              className={inputClass}
            />
          </div>

          {needsManualRefund ? (
            <p className="flex items-start gap-2 border border-emerald-400/40 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">
              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />
              Refund {formatPrice(order.total)} manually via your UPI app, then upload the payment
              screenshot below. The customer will see this screenshot in their orders tab.
            </p>
          ) : isOnline ? (
            <p className="flex items-start gap-2 border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              No captured online payment found for this order — no refund is needed.
            </p>
          ) : (
            <p className="flex items-start gap-2 border border-border bg-surface-2/40 px-3 py-2 text-xs text-muted-foreground">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              Cash on delivery order — no online refund will be processed. Screenshot upload is
              still required to cancel the order.
            </p>
          )}

          <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Payment / refund screenshot *
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label
                  htmlFor="admin-refund-screenshot"
                  className={cn(
                    smallButtonClass,
                    (uploading || submitting) && "pointer-events-none opacity-50",
                  )}
                >
                  {uploading ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Upload className="size-3.5" />
                  )}
                  {uploading ? "Uploading..." : screenshot ? "Replace screenshot" : "Upload screenshot"}
                </label>
                <input
                  id="admin-refund-screenshot"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  className="sr-only"
                  onChange={(e) => void handleScreenshotFile(e)}
                  disabled={uploading || submitting}
                />
                {screenshot && (
                  <button
                    type="button"
                    onClick={() => setScreenshot("")}
                    className="text-[10px] uppercase tracking-widest text-muted-foreground hover:text-destructive"
                  >
                    Remove
                  </button>
                )}
              </div>
              {screenshot && (
                <a
                  href={screenshot}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="mt-3 inline-block"
                >
                  <img
                    src={screenshot}
                    alt="Refund payment screenshot preview"
                    className="max-h-40 border border-border object-contain"
                  />
                </a>
              )}
              <p className="mt-2 text-[11px] text-muted-foreground">
                Upload the refund/payment screenshot. Without a screenshot the order cannot be
                cancelled. This will be shown to the customer in their orders tab.
              </p>
            </div>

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
              onClick={() => void handleConfirm()}
              disabled={submitting || uploading || !screenshot}
              className="inline-flex cursor-pointer items-center gap-2 bg-destructive px-5 py-2.5 font-display text-[0.65rem] uppercase tracking-[0.25em] text-white transition-colors hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && <Loader2 className="size-3.5 animate-spin" />}
              {submitting ? "Cancelling..." : "Cancel order"}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting || uploading}
              className={smallButtonClass}
            >
              Keep order
            </button>
          </div>
          {!screenshot && (
            <p className="text-[11px] text-amber-300">
              Upload a screenshot above to enable the Cancel order button.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function ManageDeliveryDateDialog({
  order,
  token,
  onClose,
  onUpdated,
}: {
  order: AdminOrderRecord;
  token: string;
  onClose: () => void;
  onUpdated: (order: AdminOrderRecord) => void;
}) {
  const currentDate = getOrderDeliveryDate(order);
  const currentValue = deliveryDateInputValue(currentDate);
  const [dateValue, setDateValue] = useState(currentValue);
  const [note, setNote] = useState(order.deliveryDelayNote || "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isExtended = Boolean(dateValue) && dateValue > currentValue;
  const canSave =
    Boolean(dateValue) && dateValue >= currentValue && (!isExtended || Boolean(note.trim()));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, submitting]);

  const handleSave = async () => {
    if (!dateValue) {
      setError("Please choose a new delivery date.");
      return;
    }
    if (dateValue < currentValue) {
      setError("Delivery date can only be extended.");
      return;
    }
    if (isExtended && !note.trim()) {
      setError("Late delivery note is required when extending the delivery date.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const updated = await updateOrderRecord(token, order.id, {
        deliveryDate: dateValue,
        deliveryDelayNote: note.trim(),
      });
      toast.success(`Delivery date updated for ${updated.orderNumber}`);
      onUpdated(updated);
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const customerName = order.customer?.name || order.shippingAddress?.fullName || "Customer";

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
        aria-label={`Manage delivery date for ${order.orderNumber}`}
        className="my-4 w-full max-w-lg border border-border bg-background shadow-lux md:my-12"
      >
        <header className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <p className="eyebrow text-gold">Manage delivery date</p>
            <h2 className="mt-1 truncate font-display text-xl">{order.orderNumber}</h2>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {customerName} · {formatPrice(order.total)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close manage delivery date dialog"
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center border border-border text-muted-foreground transition-colors hover:border-gold hover:text-gold disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="space-y-5 p-5">
          <p className="border border-border bg-surface-2/40 px-3 py-2.5 text-xs text-muted-foreground">
            Current delivery date:{" "}
            <span className="text-gold">{formatDateOnly(currentDate)}</span>. You can only extend
            this date. The customer will see the updated date and your late delivery note in My
            Orders.
          </p>

          <div>
            <label
              htmlFor={`admin-delivery-date-${order.id}`}
              className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground"
            >
              New delivery date *
            </label>
            <input
              id={`admin-delivery-date-${order.id}`}
              type="date"
              min={currentValue}
              value={dateValue}
              onChange={(e) => setDateValue(e.target.value)}
              disabled={submitting}
              className={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor={`admin-delivery-note-${order.id}`}
              className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground"
            >
              Late delivery note {isExtended ? "*" : "(optional)"}
            </label>
            <textarea
              id={`admin-delivery-note-${order.id}`}
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Tell the customer why the delivery is delayed..."
              disabled={submitting}
              className={inputClass}
            />
            {isExtended && (
              <p className="mt-2 text-[11px] text-amber-300">
                A note is required when extending the delivery date.
              </p>
            )}
          </div>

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
              onClick={() => void handleSave()}
              disabled={submitting || !canSave}
              className="inline-flex cursor-pointer items-center gap-2 bg-gold px-5 py-2.5 font-display text-[0.65rem] uppercase tracking-[0.25em] text-background transition-colors hover:bg-gold/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Save className="size-3.5" />
              )}
              {submitting ? "Saving..." : "Save delivery date"}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className={smallButtonClass}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function RefundOrderDialog({
  order,
  token,
  onClose,
  onRefunded,
}: {
  order: AdminOrderRecord;
  token: string;
  onClose: () => void;
  onRefunded: (order: AdminOrderRecord) => void;
}) {
  const [screenshot, setScreenshot] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting && !uploading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, submitting, uploading]);

  const handleScreenshotFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const url = await uploadProductImage(token, file);
      setScreenshot(url);
      toast.success("Refund screenshot uploaded");
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (!screenshot) {
      setError("Please upload the refund payment screenshot first.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const updated = await updateOrderRecord(token, order.id, { refundScreenshot: screenshot });
      toast.success(`Refund completed for ${updated.orderNumber} — customer can see the screenshot`);
      onRefunded(updated);
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const customerName = order.customer?.name || order.shippingAddress?.fullName || "Customer";

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-[130] flex items-start justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting && !uploading) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Refund order ${order.orderNumber}`}
        className="my-4 w-full max-w-lg border border-border bg-background shadow-lux md:my-12"
      >
        <header className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <p className="eyebrow text-gold">Refund order</p>
            <h2 className="mt-1 truncate font-display text-xl">{order.orderNumber}</h2>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {customerName} · {formatPrice(order.total)} · Online payment
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting || uploading}
            aria-label="Close refund dialog"
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center border border-border text-muted-foreground transition-colors hover:border-gold hover:text-gold disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="space-y-5 p-5">
          <p className="border border-gold/40 bg-gold/10 px-3 py-2.5 text-xs text-gold">
            Customer cancelled this paid online order. Refund the amount and upload the refund
            payment screenshot below. Once uploaded, the Refund button will be removed and the
            customer will see this screenshot in their orders tab.
          </p>

          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Refund payment screenshot *
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label
                htmlFor={`admin-refund-order-screenshot-${order.id}`}
                className={cn(
                  smallButtonClass,
                  (uploading || submitting) && "pointer-events-none opacity-50",
                )}
              >
                {uploading ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Upload className="size-3.5" />
                )}
                {uploading ? "Uploading..." : screenshot ? "Replace screenshot" : "Upload screenshot"}
              </label>
              <input
                id={`admin-refund-order-screenshot-${order.id}`}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                className="sr-only"
                onChange={(e) => void handleScreenshotFile(e)}
                disabled={uploading || submitting}
              />
              {screenshot && (
                <button
                  type="button"
                  onClick={() => setScreenshot("")}
                  className="text-[10px] uppercase tracking-widest text-muted-foreground hover:text-destructive"
                >
                  Remove
                </button>
              )}
            </div>
            {screenshot && (
              <a
                href={screenshot}
                target="_blank"
                rel="noreferrer noopener"
                className="mt-3 inline-block"
              >
                <img
                  src={screenshot}
                  alt="Refund payment screenshot preview"
                  className="max-h-48 border border-border object-contain"
                />
              </a>
            )}
          </div>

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
              disabled={submitting || uploading || !screenshot}
              className="inline-flex cursor-pointer items-center gap-2 bg-gold px-5 py-2.5 font-display text-[0.65rem] uppercase tracking-[0.25em] text-background transition-colors hover:bg-gold/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && <Loader2 className="size-3.5 animate-spin" />}
              {submitting ? "Saving..." : "Complete refund"}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting || uploading}
              className={smallButtonClass}
            >
              Close
            </button>
          </div>
          {!screenshot && (
            <p className="text-[11px] text-amber-300">
              Upload the refund screenshot to enable Complete refund.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function ProductDetailsModal({
  item,
  token,
  onClose,
}: {
  item: OrderItem;
  token: string;
  onClose: () => void;
}) {
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeImage, setActiveImage] = useState(item.image);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchAdminProducts(token)
      .then((list) => {
        if (cancelled) return;
        const found = list.find((entry) => entry.slug === item.slug) ?? null;
        const resolved = found ?? getFallbackProduct(item.slug) ?? null;
        setProduct(resolved);
        if (resolved) {
          const matchedColor = resolved.colors?.find(
            (color) => color.name.trim().toLowerCase() === item.color.trim().toLowerCase(),
          );
          setActiveImage(matchedColor?.image || resolved.image || item.image);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const fallback = getFallbackProduct(item.slug) ?? null;
        setProduct(fallback);
        if (!fallback) setError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, item.slug, item.color, item.image]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const orderedSize = item.size.trim();
  const orderedColor = item.color.trim();
  const sizes = product?.sizes ?? [];
  const colors = product?.colors ?? [];
  const sizeMatches =
    sizes.length > 0 && sizes.some((size) => size.trim().toLowerCase() === orderedSize.toLowerCase());
  const colorMatches =
    colors.length > 0 &&
    colors.some((color) => color.name.trim().toLowerCase() === orderedColor.toLowerCase());
  const gallery = product
    ? Array.from(
        new Set(
          [
            product.image,
            ...(product.colors ?? []).flatMap((color) => [
              color.image ?? "",
              ...(color.gallery ?? []),
            ]),
            ...(product.gallery ?? []),
          ].filter((url): url is string => Boolean(url && url.trim())),
        ),
      )
    : [];
  const shownImage = activeImage || product?.image || item.image;
  const outOfStock = product ? Number(product.stock ?? 0) <= 0 : false;
  const hidden = product ? product.isActive === false : false;

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Product details for ${item.name}`}
        className="my-4 w-full max-w-2xl border border-border bg-background shadow-lux md:my-10"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-background px-5 py-4 md:px-6">
          <div className="min-w-0">
            <p className="eyebrow text-gold">Product details</p>
            <h2 className="mt-1 truncate font-display text-xl">{product?.name || item.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center border border-border text-muted-foreground transition-colors hover:border-gold hover:text-gold"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="space-y-5 p-5 md:p-6">
          {/* Ordered snapshot from the order */}
          <section className="border border-gold/30 bg-gold/5 p-3">
            <p className="eyebrow text-gold">Ordered item</p>
            <div className="mt-3 flex items-center gap-3">
              <div className="h-20 w-16 shrink-0 overflow-hidden border border-border bg-surface-2">
                {item.image ? (
                  <img src={item.image} alt={item.name} className="size-full object-cover" />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-sm">{item.name}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Size <span className="text-foreground">{item.size}</span> · Colour{" "}
                  <span className="text-foreground">{item.color}</span> · Qty{" "}
                  <span className="text-foreground">{item.qty}</span>
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {formatPrice(item.price)} each · {formatPrice(item.price * item.qty)} total
                </p>
              </div>
            </div>
          </section>

          {loading ? (
            <div className="flex items-center justify-center gap-2 border border-border py-10 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin text-gold" /> Loading product…
            </div>
          ) : !product ? (
            <div className="border border-amber-400/40 bg-amber-400/10 p-4 text-xs text-amber-200">
              <p className="flex items-center gap-2 font-display uppercase tracking-wider">
                <ImageOff className="size-4" /> Product not found in catalogue
              </p>
              <p className="mt-2 text-amber-100/80">
                {error ||
                  "This product may have been deleted. Only the item details saved with the order are available."}
              </p>
            </div>
          ) : (
            <>
              {/* Product images */}
              <section>
                <div className="flex aspect-[4/5] max-h-[360px] w-full items-center justify-center overflow-hidden border border-border bg-surface-2">
                  {shownImage ? (
                    <img
                      src={shownImage}
                      alt={product.name}
                      className="size-full object-contain"
                    />
                  ) : (
                    <ImageOff className="size-8 text-muted-foreground" />
                  )}
                </div>
                {gallery.length > 1 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {gallery.slice(0, 8).map((url) => (
                      <button
                        key={url}
                        type="button"
                        onClick={() => setActiveImage(url)}
                        aria-label={`View product image`}
                        className={cn(
                          "size-14 shrink-0 cursor-pointer overflow-hidden border transition-colors",
                          shownImage === url ? "border-gold" : "border-border hover:border-gold/50",
                        )}
                      >
                        <img src={url} alt="" className="size-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* Product match info */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="border border-border px-2 py-0.5 text-[9px] uppercase tracking-widest text-muted-foreground">
                    {product.category}
                  </span>
                  <span className="font-display text-base">{formatPrice(product.price)}</span>
                  {hidden && (
                    <span className="border border-border bg-foreground/5 px-2 py-0.5 text-[9px] uppercase tracking-widest text-muted-foreground">
                      Hidden product
                    </span>
                  )}
                  <span
                    className={cn(
                      "border px-2 py-0.5 text-[9px] uppercase tracking-widest",
                      outOfStock
                        ? "border-amber-400/40 bg-amber-400/10 text-amber-300"
                        : "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
                    )}
                  >
                    {outOfStock ? "Out of stock" : `In stock (${product.stock ?? 0})`}
                  </span>
                </div>

                {sizeMatches && colorMatches ? (
                  <p className="flex items-start gap-2 border border-emerald-400/40 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />
                    Ordered size and colour match the current product.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {!sizeMatches && (
                      <p className="flex items-start gap-2 border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                        <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                        Ordered size “{item.size}” is not in the product's current sizes
                        {sizes.length > 0 ? ` (${sizes.join(", ")})` : ""}.
                      </p>
                    )}
                    {!colorMatches && (
                      <p className="flex items-start gap-2 border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                        <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                        Ordered colour “{item.color}” is not listed on this product.
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                    Sizes
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {sizes.length > 0 ? (
                      sizes.map((size) => {
                        const matched =
                          size.trim().toLowerCase() === orderedSize.toLowerCase();
                        return (
                          <span
                            key={size}
                            className={cn(
                              "border px-2.5 py-1 text-[10px] uppercase tracking-widest",
                              matched
                                ? "border-gold bg-gold/10 text-gold"
                                : "border-border text-muted-foreground",
                            )}
                          >
                            {size}
                            {matched ? " · ordered" : ""}
                          </span>
                        );
                      })
                    ) : (
                      <span className="text-xs text-muted-foreground">No sizes listed</span>
                    )}
                  </div>
                </div>

                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                    Colours
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {colors.length > 0 ? (
                      colors.map((color) => {
                        const matched =
                          color.name.trim().toLowerCase() === orderedColor.toLowerCase();
                        return (
                          <span
                            key={color.name}
                            className={cn(
                              "inline-flex items-center gap-2 border px-2.5 py-1 text-[10px] uppercase tracking-widest",
                              matched
                                ? "border-gold bg-gold/10 text-gold"
                                : "border-border text-muted-foreground",
                            )}
                          >
                            <span
                              className="size-3 rounded-full border border-border"
                              style={{ backgroundColor: color.hex }}
                            />
                            {color.name}
                            {matched ? " · ordered" : ""}
                          </span>
                        );
                      })
                    ) : (
                      <span className="text-xs text-muted-foreground">No colours listed</span>
                    )}
                  </div>
                </div>

                {product.description && (
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                      Description
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      {product.description}
                    </p>
                  </div>
                )}

                {product.details?.length > 0 && (
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                      Details
                    </p>
                    <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                      {product.details.map((detail) => (
                        <li key={detail}>— {detail}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <a
                  href={`/product/${product.slug}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={cn(smallButtonClass, "w-full sm:w-auto")}
                >
                  <ExternalLink className="size-3.5" /> Open product page
                </a>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
