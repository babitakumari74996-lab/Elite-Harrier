import { Link, useRouterState } from "@tanstack/react-router";
import { motion, AnimatePresence, useScroll, useMotionValueEvent } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Search, ShoppingBag, Home, Package, MessageCircle, User, Menu, X } from "lucide-react";
import { useShop, cartCount } from "@/store/shop";
import { useAuth } from "@/store/auth";
import { categories } from "@/lib/products";
import { cn } from "@/lib/utils";
import { shopConfig } from "@/config/shop.config";
import { SearchModal } from "@/components/site/SearchModal";
import { ProfileMenu } from "@/components/site/ProfileMenu";
import { fetchMyOrders } from "@/lib/orders";

const links = [
  { to: "/shop", label: "Shop" },
  { to: "/lookbook", label: "Lookbook" },
  { to: "/atelier", label: "Atelier" },
] as const;

const bottomNavItems = [
  { to: "/", label: "Home", icon: Home },
  { to: "/", label: "Cart", icon: ShoppingBag, action: "cart" },
  { to: "/", label: "Search", icon: Search, action: "search" },
  { to: "/account", label: "Orders", icon: Package },
  { to: "/account", label: "Profile", icon: User },
] as const;

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [mega, setMega] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [bottomNavVisible, setBottomNavVisible] = useState(true);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const { scrollY } = useScroll();
  const refreshMe = useAuth((s) => s.refreshMe);
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const signedIn = Boolean(token && user);
  const [orderCount, setOrderCount] = useState(0);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setOrderCount(0);
      return;
    }
    const loadOrderCount = () => {
      void fetchMyOrders(token)
        .then((orders) => {
          if (!cancelled) setOrderCount(orders.length);
        })
        .catch(() => {
          // Keep the last known count if the request fails.
        });
    };
    loadOrderCount();
    window.addEventListener("k2:orders-updated", loadOrderCount);
    return () => {
      cancelled = true;
      window.removeEventListener("k2:orders-updated", loadOrderCount);
    };
  }, [token]);

  useEffect(() => {
    const onTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      touchStart.current = { x: touch.clientX, y: touch.clientY };
    };
    const onTouchMove = (e: TouchEvent) => {
      const start = touchStart.current;
      const touch = e.touches[0];
      if (!start || !touch) return;
      const diffX = touch.clientX - start.x;
      const diffY = touch.clientY - start.y;
      const THRESHOLD = 30;
      if (Math.abs(diffY) < THRESHOLD || Math.abs(diffY) < Math.abs(diffX)) return;

      if (diffY < 0) {
        // Swipe up -> slide nav down and hide
        setBottomNavVisible(false);
      } else {
        // Swipe down -> slide nav back up
        setBottomNavVisible(true);
      }
      touchStart.current = null;
    };
    const onTouchEnd = () => {
      touchStart.current = null;
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, []);

  const isActive = (path: string) => {
    if (path === "/") return pathname === "/";
    // Product detail pages belong to the Shop section.
    if (path === "/shop") {
      return (
        pathname === "/shop" || pathname.startsWith("/shop/") || pathname.startsWith("/product/")
      );
    }
    return pathname === path || pathname.startsWith(`${path}/`);
  };
  const onAccount = isActive("/account");
  const isProductPage = pathname.startsWith("/product/");
  const cart = useShop((s) => s.cart);
  const cartOpen = useShop((s) => s.cartOpen);
  const setCartOpen = useShop((s) => s.setCartOpen);

  useMotionValueEvent(scrollY, "change", (v) => setScrolled(v > 40));

  return (
    <>
      <motion.header
        initial={{ y: -80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
        onMouseLeave={() => setMega(false)}
        className={cn(
          "fixed inset-x-0 top-0 z-50 transition-all duration-700",
          scrolled || mega ? "glass" : "bg-transparent",
        )}
      >
        <nav
          aria-label="Primary"
          className="mx-auto grid max-w-[1600px] grid-cols-[auto_1fr_auto] items-center gap-4 px-5 py-4 md:px-10"
        >
          <div className="flex min-w-0 items-center gap-8">
            <button className="md:hidden" onClick={() => setMobile(true)} aria-label="Open menu">
              <Menu className="size-5" />
            </button>
            <ul className="hidden items-center gap-8 md:flex">
              <li>
                <button
                  onMouseEnter={() => setMega(true)}
                  onFocus={() => setMega(true)}
                  className="eyebrow lux-underline text-foreground"
                  aria-expanded={mega}
                >
                  Collections
                </button>
              </li>
              {links.map((l) => {
                const active = isActive(l.to);
                return (
                  <li key={l.to}>
                    <Link
                      to={l.to}
                      onMouseEnter={() => setMega(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "eyebrow lux-underline transition-colors",
                        active ? "text-gold" : "text-foreground/80 hover:text-foreground",
                      )}
                    >
                      {l.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>

          <Link
            to="/"
            className="justify-self-center font-display text-lg tracking-[0.42em] text-foreground md:text-xl"
          >
            {shopConfig.shopName}
          </Link>

          <div className="flex items-center gap-5 justify-self-end">
            <div className="hidden items-center gap-5 md:flex">
              <button
                aria-label="Search"
                className="flex cursor-pointer items-center gap-2 text-foreground/80 hover:text-gold"
                onClick={() => setSearchOpen(true)}
              >
                <Search className="size-[18px]" />
              </button>
              <Link
                to="/account"
                aria-label="Orders"
                aria-current={signedIn && onAccount ? "page" : undefined}
                className={cn(
                  "relative transition-colors hover:text-gold",
                  signedIn && onAccount ? "text-gold" : "text-foreground/80",
                )}
              >
                <Package className="size-[18px]" />
                {orderCount > 0 && (
                  <span className="absolute -right-2 -top-2 font-display text-[10px] text-gold">
                    {orderCount}
                  </span>
                )}
              </Link>
              <button
                onClick={() => setCartOpen(true)}
                aria-label={`Open cart, ${cartCount(cart)} items`}
                className="relative cursor-pointer text-foreground/80 hover:text-gold"
              >
                <ShoppingBag className="size-[18px]" />
                {cartCount(cart) > 0 && (
                  <span className="absolute -right-2 -top-2 font-display text-[10px] text-gold">
                    {cartCount(cart)}
                  </span>
                )}
              </button>
              <ProfileMenu
                variant="desktop"
                className={cn(
                  "relative flex items-center justify-center transition-colors hover:text-gold",
                  !signedIn && onAccount ? "text-gold" : "text-foreground/80",
                )}
                avatarClassName="size-6 rounded-full object-cover ring-1 ring-border"
                iconClassName="size-[18px]"
              />
            </div>
            <a
              href={`https://wa.me/${shopConfig.whatsappNumber}`}
              target="_blank"
              rel="noreferrer noopener"
              aria-label="Chat with a stylist on WhatsApp"
              className="text-foreground/80 hover:text-gold md:hidden"
            >
              <MessageCircle className="size-[18px]" />
            </a>
          </div>
        </nav>

        <AnimatePresence>
          {mega && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="hidden overflow-hidden border-t border-border md:block"
            >
              <div className="mx-auto grid max-w-[1600px] grid-cols-4 gap-10 px-10 py-12">
                <div>
                  <p className="eyebrow">Categories</p>
                  <ul className="mt-5 space-y-3">
                    {categories.map((c) => (
                      <li key={c}>
                        <Link
                          to="/shop"
                          search={{ category: c }}
                          onClick={() => setMega(false)}
                          className="font-display text-2xl text-foreground/70 transition-colors hover:text-gold"
                        >
                          {c}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="eyebrow">Seasonal</p>
                  <ul className="mt-5 space-y-3 text-sm text-muted-foreground">
                    <li>FW-VII — Nocturne</li>
                    <li>Resort — Salt & Stone</li>
                    <li>The Archive</li>
                    <li>Made to Order</li>
                  </ul>
                </div>
                <div className="col-span-2">
                  <p className="eyebrow">Featured</p>
                  <p className="mt-5 max-w-md font-display text-3xl leading-tight">
                    Nocturne — twelve pieces cut for the hours after dark.
                  </p>
                  <Link
                    to="/lookbook"
                    onClick={() => setMega(false)}
                    className="eyebrow lux-underline mt-6 inline-block text-gold"
                  >
                    View the film
                  </Link>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.header>

      <AnimatePresence>
        {mobile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-background md:hidden"
          >
            <div className="flex items-center justify-between px-5 py-4">
              <span className="font-display tracking-[0.4em]">MENU</span>
              <button onClick={() => setMobile(false)} aria-label="Close menu">
                <X className="size-5" />
              </button>
            </div>
            <ul className="mt-8 space-y-2 px-5">
              {links.map((l, i) => (
                <motion.li
                  key={l.to}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.06 * i, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Link
                    to={l.to}
                    onClick={() => setMobile(false)}
                    aria-current={isActive(l.to) ? "page" : undefined}
                    className={cn(
                      "block border-b border-border py-5 font-display text-4xl transition-colors",
                      isActive(l.to) ? "text-gold" : "text-foreground hover:text-gold",
                    )}
                  >
                    {l.label}
                  </Link>
                </motion.li>
              ))}
            </ul>
            <div className="mt-10 px-5">
              <p className="eyebrow">Categories</p>
              <div className="mt-4 flex flex-wrap gap-3">
                {categories.map((c) => (
                  <Link
                    key={c}
                    to="/shop"
                    search={{ category: c }}
                    onClick={() => setMobile(false)}
                    className="border border-border px-4 py-2 text-xs tracking-widest text-muted-foreground"
                  >
                    {c}
                  </Link>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Bottom Navigation - Floating (hidden on product pages, which
          use their own fixed Add to cart / Buy now bar) */}
      {!isProductPage && (
      <nav
        className="fixed inset-x-3 bottom-2 z-50 md:hidden"
        aria-label="Bottom navigation"
        style={{
          transform: bottomNavVisible ? "translateY(0)" : "translateY(120%)",
          opacity: bottomNavVisible ? 1 : 0,
          pointerEvents: bottomNavVisible ? "auto" : "none",
          transition:
            "transform 0.6s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.6s cubic-bezier(0.16, 1, 0.3, 1)",
        }}
      >
        <div className="glass rounded-[40px] border border-border px-2 py-2 shadow-lux">
          <ul className="flex w-full items-center justify-between gap-1" role="tablist">
            {bottomNavItems.map((item, index) => {
              const Icon = item.icon;
              const action = "action" in item ? item.action : null;
              const active =
                action === "cart"
                  ? cartOpen
                  : action === "search"
                    ? searchOpen
                    : item.label === "Orders"
                      ? signedIn && isActive(item.to)
                      : item.label === "Profile"
                        ? !signedIn && isActive("/account")
                        : isActive(item.to);
              const itemClass = cn(
                "relative flex items-center justify-center size-10 cursor-pointer transition-colors rounded-full",
                active
                  ? "text-gold bg-gold/10"
                  : "text-foreground/60 hover:text-foreground hover:bg-foreground/5",
              );
              const inner = (
                <>
                  <Icon className="size-5" />
                  {item.icon === ShoppingBag && cartCount(cart) > 0 && (
                    <span className="absolute -right-1 -top-1 font-display text-[9px] text-gold">
                      {cartCount(cart)}
                    </span>
                  )}
                </>
              );
              return (
                <li key={item.label} role="tab" className="flex flex-1 flex-col items-center gap-1">
                  {action === "cart" ? (
                    <button
                      type="button"
                      onClick={() => setCartOpen(true)}
                      className={itemClass}
                      aria-label={item.label}
                    >
                      {inner}
                    </button>
                  ) : action === "search" ? (
                    <button
                      type="button"
                      onClick={() => setSearchOpen(true)}
                      className={itemClass}
                      aria-label={item.label}
                    >
                      {inner}
                    </button>
                  ) : item.label === "Profile" ? (
                    <ProfileMenu
                      variant="mobile"
                      className={itemClass}
                      avatarClassName="size-5 rounded-full object-cover"
                      iconClassName="size-5"
                    />
                  ) : (
                    <Link
                      to={item.to}
                      onClick={() => setSearchOpen(false)}
                      className={itemClass}
                      aria-current={active ? "page" : undefined}
                      aria-label={item.label}
                    >
                      {inner}
                    </Link>
                  )}
                  <span
                    className={cn(
                      "text-[10px] uppercase tracking-widest",
                      active ? "text-gold" : "text-muted-foreground",
                    )}
                  >
                    {item.label}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>
      )}
      <SearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
