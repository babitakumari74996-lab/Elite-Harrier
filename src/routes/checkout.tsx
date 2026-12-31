import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Banknote, CreditCard, Lock, ShoppingBag, Truck } from "lucide-react";
import { toast } from "sonner";
import { useShop, cartSubtotal, COUPONS } from "@/store/shop";
import { useAuth } from "@/store/auth";
import {
  createOrder,
  initiateRazorpayPayment,
  verifyRazorpayPayment,
  type OrderAddress,
  type OrderRecord,
  type PaymentMethod,
} from "@/lib/orders";
import { loadRazorpayCheckout, type RazorpayPaymentResponse } from "@/lib/razorpay";
import { formatPrice } from "@/lib/products";
import { shopConfig } from "@/config/shop.config";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: `Checkout — ${shopConfig.shopName}` },
      { name: "description", content: "Complete your order securely." },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "/checkout" }],
  }),
  component: CheckoutPage,
});

const inputClass =
  "mt-1.5 w-full border border-border bg-transparent px-3 py-2.5 text-sm outline-none placeholder:text-muted-foreground focus:border-gold";

class PaymentDismissedError extends Error {
  orderNumber: string;

  constructor(orderNumber: string) {
    super("Payment cancelled");
    this.name = "PaymentDismissedError";
    this.orderNumber = orderNumber;
  }
}

function CheckoutPage() {
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const navigate = useNavigate();
  const { cart, coupon, applyCoupon, clearCart, setCartOpen } = useShop();

  const [code, setCode] = useState("");
  const [placing, setPlacing] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("online");
  const [address, setAddress] = useState<OrderAddress>(() => {
    const saved = user?.addresses?.find((a) => a.isDefault) ?? user?.addresses?.[0];
    return {
      fullName: saved?.fullName ?? user?.name ?? "",
      phone: saved?.phone ?? user?.phone ?? "",
      line1: saved?.line1 ?? "",
      line2: saved?.line2 ?? "",
      city: saved?.city ?? "",
      state: saved?.state ?? "",
      pincode: saved?.pincode ?? "",
      country: saved?.country ?? "India",
    };
  });

  const updateAddress = (field: keyof OrderAddress, value: string) => {
    setAddress((prev) => ({ ...prev, [field]: value }));
  };

  const subtotal = cartSubtotal(cart);
  const discount = coupon ? subtotal * (COUPONS[coupon] ?? 0) : 0;
  const shipping = subtotal > 500 || subtotal === 0 ? 0 : 25;
  const total = subtotal - discount + shipping;

  const openRazorpayCheckout = async (order: OrderRecord, prefill: OrderAddress) => {
    if (!token || !user) throw new Error("Please sign in to place your order");

    const session = await initiateRazorpayPayment(token, order.id);
    const ready = await loadRazorpayCheckout();
    if (!ready || !window.Razorpay) {
      throw new Error(
        "Could not load Razorpay checkout. Please check your connection and try again.",
      );
    }
    const RazorpayCheckout = window.Razorpay;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const settle = (action: () => void) => {
        if (settled) return;
        settled = true;
        action();
      };

      try {
        const checkout = new RazorpayCheckout({
          key: session.keyId,
          amount: session.amount,
          currency: session.currency,
          name: shopConfig.todayFashion.enabled
            ? shopConfig.todayFashion.shopName
            : shopConfig.shopName,
          description: `Order ${order.orderNumber}`,
          order_id: session.razorpayOrderId,
          prefill: {
            name: prefill.fullName,
            email: user.email,
            // Razorpay expects an international format; most Indian numbers are
            // entered as 10 digits, so add +91 when no country code is present.
            contact: /^\d{10}$/.test(prefill.phone) ? `+91${prefill.phone}` : prefill.phone,
          },
          notes: {
            orderId: order.id,
            orderNumber: order.orderNumber,
          },
          theme: { color: "#c9a45c" },
          modal: {
            ondismiss: () => {
              settle(() => reject(new PaymentDismissedError(order.orderNumber)));
            },
          },
          handler: (response: RazorpayPaymentResponse) => {
            void (async () => {
              try {
                const verified = await verifyRazorpayPayment(token, {
                  orderId: order.id,
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                });
                clearCart();
                window.dispatchEvent(new Event("k2:orders-updated"));
                toast.success(`Payment successful — order ${verified.orderNumber} confirmed`);
                settle(() => resolve());
              } catch (err) {
                settle(() =>
                  reject(err instanceof Error ? err : new Error("Payment verification failed")),
                );
              }
            })();
          },
        });
        checkout.open();
      } catch (err) {
        settle(() =>
          reject(err instanceof Error ? err : new Error("Could not open Razorpay checkout")),
        );
      }
    });
  };

  const placeOrder = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token || !user) {
      toast.error("Please sign in to place your order");
      return;
    }
    if (cart.length === 0) {
      toast.error("Your cart is empty");
      return;
    }

    const cleanAddress: OrderAddress = {
      fullName: String(address.fullName ?? "").trim(),
      phone: String(address.phone ?? "").trim(),
      line1: String(address.line1 ?? "").trim(),
      line2: String(address.line2 ?? "").trim(),
      city: String(address.city ?? "").trim(),
      state: String(address.state ?? "").trim(),
      pincode: String(address.pincode ?? "").trim(),
      country: String(address.country ?? "").trim() || "India",
    };

    const required: [keyof OrderAddress, string][] = [
      ["fullName", "Full name"],
      ["phone", "Phone number"],
      ["line1", "Address line 1"],
      ["city", "City"],
      ["state", "State"],
      ["pincode", "Pincode"],
    ];
    for (const [field, label] of required) {
      if (!String(cleanAddress[field] ?? "").trim()) {
        setCheckoutError(`${label} is required`);
        return;
      }
    }
    if (cleanAddress.phone.length < 6) {
      setCheckoutError("Enter a valid phone number");
      return;
    }
    if (!/^\d{4,10}$/.test(cleanAddress.pincode)) {
      setCheckoutError("Enter a valid pincode");
      return;
    }

    setPlacing(true);
    setCheckoutError(null);
    try {
      const order = await createOrder(token, {
        items: cart,
        coupon,
        shippingAddress: cleanAddress,
        paymentMethod,
      });

      if (paymentMethod === "online") {
        await openRazorpayCheckout(order, cleanAddress);
        void navigate({
          to: "/order-success",
          search: { orderId: order.id },
          replace: true,
        });
        return;
      }

      toast.success(`Order ${order.orderNumber} placed`);
      clearCart();
      window.dispatchEvent(new Event("k2:orders-updated"));
      void navigate({
        to: "/order-success",
        search: { orderId: order.id },
        replace: true,
      });
    } catch (err) {
      if (err instanceof PaymentDismissedError) {
        window.dispatchEvent(new Event("k2:orders-updated"));
        const message = `Payment cancelled — order ${err.orderNumber} is saved as payment pending in My Orders.`;
        setCheckoutError(message);
        toast(message);
      } else {
        const message = err instanceof Error ? err.message : "Could not place order";
        setCheckoutError(message);
        toast.error(message);
      }
    } finally {
      setPlacing(false);
    }
  };

  if (!token || !user) {
    return (
      <div className="mx-auto max-w-md px-5 pb-32 pt-36 text-center md:pt-44">
        <p className="eyebrow">Checkout</p>
        <h1 className="mt-4 font-display text-4xl">Sign in to continue</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Sign in to your account to complete your order.
        </p>
        <Link
          to="/account"
          className="mt-8 inline-block bg-gold px-8 py-4 font-display text-[0.7rem] uppercase tracking-[0.3em] text-background transition-colors hover:bg-gold/90"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-md px-5 pb-32 pt-36 text-center md:pt-44">
        <ShoppingBag className="mx-auto size-8 text-gold" />
        <h1 className="mt-4 font-display text-4xl">Your cart is empty</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Add a piece to your cart before checking out.
        </p>
        <Link
          to="/shop"
          className="mt-8 inline-block bg-foreground px-8 py-4 font-display text-[0.7rem] uppercase tracking-[0.3em] text-background transition-colors hover:bg-gold"
        >
          Explore the collection
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1600px] px-5 pb-32 pt-28 md:px-10 md:pt-36">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-8">
        <div>
          <p className="eyebrow">Secure checkout</p>
          <h1 className="mt-4 font-display text-[clamp(2rem,5vw,4rem)] leading-none">Checkout</h1>
        </div>
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="cursor-pointer border border-border px-5 py-3 text-[11px] uppercase tracking-[0.25em] text-muted-foreground transition-colors hover:border-gold hover:text-gold"
        >
          Edit cart
        </button>
      </div>

      <form
        onSubmit={placeOrder}
        noValidate
        className="mt-10 grid gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16"
      >
        <div>
          {/* Delivery details */}
          <section>
            <h2 className="font-display text-sm uppercase tracking-[0.25em]">Delivery details</h2>
            <p className="mt-2 text-xs text-muted-foreground">
              Order updates will be saved to {user.email}.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="checkout-name" className="eyebrow">
                  Full name
                </label>
                <input
                  id="checkout-name"
                  autoComplete="name"
                  value={address.fullName}
                  onChange={(e) => updateAddress("fullName", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="checkout-phone" className="eyebrow">
                  Phone
                </label>
                <input
                  id="checkout-phone"
                  type="tel"
                  autoComplete="tel"
                  value={address.phone}
                  onChange={(e) => updateAddress("phone", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="checkout-line1" className="eyebrow">
                  Address line 1
                </label>
                <input
                  id="checkout-line1"
                  autoComplete="address-line1"
                  value={address.line1}
                  onChange={(e) => updateAddress("line1", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="checkout-line2" className="eyebrow">
                  Address line 2 (optional)
                </label>
                <input
                  id="checkout-line2"
                  autoComplete="address-line2"
                  value={address.line2 ?? ""}
                  onChange={(e) => updateAddress("line2", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="checkout-city" className="eyebrow">
                  City
                </label>
                <input
                  id="checkout-city"
                  autoComplete="address-level2"
                  value={address.city}
                  onChange={(e) => updateAddress("city", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="checkout-state" className="eyebrow">
                  State
                </label>
                <input
                  id="checkout-state"
                  autoComplete="address-level1"
                  value={address.state}
                  onChange={(e) => updateAddress("state", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="checkout-pincode" className="eyebrow">
                  Pincode
                </label>
                <input
                  id="checkout-pincode"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  value={address.pincode}
                  onChange={(e) => updateAddress("pincode", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <p className="eyebrow">Country</p>
                <p className="mt-3 text-sm text-muted-foreground">{address.country || "India"}</p>
              </div>
            </div>
          </section>

          {/* Payment method */}
          <section className="mt-12">
            <h2 className="font-display text-sm uppercase tracking-[0.25em]">Payment method</h2>
            <p className="mt-2 text-xs text-muted-foreground">
              Choose how you'd like to pay for your order.
            </p>

            <RadioGroup
              value={paymentMethod}
              onValueChange={(value) => setPaymentMethod(value as PaymentMethod)}
              aria-label="Payment method"
              className="mt-6 grid gap-3 sm:grid-cols-2"
            >
              <label
                htmlFor="payment-online"
                className={cn(
                  "flex cursor-pointer items-start gap-3 border p-4 transition-colors",
                  paymentMethod === "online"
                    ? "border-gold bg-gold/5"
                    : "border-border hover:border-foreground/40",
                )}
              >
                <RadioGroupItem
                  value="online"
                  id="payment-online"
                  className="mt-0.5 border-gold text-gold"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-display text-sm">
                    <CreditCard className="size-4 text-gold" /> Pay Online by Razorpay
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    UPI, cards &amp; netbanking
                  </span>
                </span>
              </label>

              <label
                htmlFor="payment-cod"
                className={cn(
                  "flex cursor-pointer items-start gap-3 border p-4 transition-colors",
                  paymentMethod === "cod"
                    ? "border-gold bg-gold/5"
                    : "border-border hover:border-foreground/40",
                )}
              >
                <RadioGroupItem
                  value="cod"
                  id="payment-cod"
                  className="mt-0.5 border-gold text-gold"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-display text-sm">
                    <Banknote className="size-4 text-gold" /> Cash on Delivery
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Pay in cash when it arrives
                  </span>
                </span>
              </label>
            </RadioGroup>

            <p className="mt-4 border border-border bg-surface-2 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
              {paymentMethod === "online"
                ? "You'll pay securely via Razorpay using UPI, card or netbanking. Your order is confirmed as soon as the payment succeeds."
                : "Pay in cash to the delivery partner when your order is delivered."}
            </p>
          </section>
        </div>

        {/* Order summary */}
        <aside className="lg:sticky lg:top-28 lg:h-fit">
          <div className="border border-border bg-surface-2 p-6">
            <h2 className="font-display text-sm uppercase tracking-[0.25em]">
              Order summary ({cart.length})
            </h2>

            <div className="mt-4 divide-y divide-border">
              {cart.map((l) => (
                <div key={l.id} className="flex items-center gap-4 py-4">
                  <img
                    src={l.image}
                    alt={l.name}
                    loading="lazy"
                    className="h-20 w-16 shrink-0 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-sm">{l.name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {l.color} · Size {l.size} · Qty {l.qty}
                    </p>
                  </div>
                  <span className="font-display text-sm">{formatPrice(l.price * l.qty)}</span>
                </div>
              ))}
            </div>

            <div className="mt-2 flex gap-2 border-t border-border pt-5">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Promotion code"
                aria-label="Promotion code"
                className="min-w-0 flex-1 border border-border bg-transparent px-3 py-2.5 text-xs uppercase tracking-widest placeholder:text-muted-foreground"
              />
              <button
                type="button"
                onClick={() =>
                  applyCoupon(code)
                    ? toast.success(`Code ${code.toUpperCase()} applied`)
                    : toast.error("That code isn't valid")
                }
                className="cursor-pointer border border-gold px-4 text-[11px] uppercase tracking-[0.2em] text-gold"
              >
                Apply
              </button>
            </div>

            <dl className="mt-6 space-y-2 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <dt>Subtotal</dt>
                <dd>{formatPrice(subtotal)}</dd>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-gold">
                  <dt>Discount ({coupon})</dt>
                  <dd>−{formatPrice(discount)}</dd>
                </div>
              )}
              <div className="flex justify-between text-muted-foreground">
                <dt>Shipping</dt>
                <dd>{shipping === 0 ? "Complimentary" : formatPrice(shipping)}</dd>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <dt>Payment</dt>
                <dd>{paymentMethod === "online" ? "Pay Online" : "Cash on Delivery"}</dd>
              </div>
              <div className="flex justify-between border-t border-border pt-3 font-display text-base">
                <dt>Total</dt>
                <dd>{formatPrice(total)}</dd>
              </div>
            </dl>

            {checkoutError && (
              <p
                role="alert"
                className="mt-5 border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
              >
                {checkoutError}
              </p>
            )}

            <button
              type="submit"
              disabled={placing}
              className="mt-6 w-full cursor-pointer bg-gold py-4 font-display text-[0.7rem] uppercase tracking-[0.3em] text-background transition-colors hover:bg-gold/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {placing
                ? paymentMethod === "online"
                  ? "Processing payment…"
                  : "Placing order…"
                : `Place order · ${formatPrice(total)}`}
            </button>
            <p className="mt-3 text-center text-[10px] uppercase tracking-widest text-muted-foreground">
              Saved to {user.email}
            </p>
            <div className="mt-4 flex items-center justify-center gap-5 border-t border-border pt-4 text-[10px] uppercase tracking-widest text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Lock className="size-3" /> Encrypted
              </span>
              <span className="flex items-center gap-1.5">
                <Truck className="size-3" /> Free over ₹500
              </span>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
