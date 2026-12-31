import { create } from "zustand";
import { persist } from "zustand/middleware";
import { apiFetch } from "@/lib/api";

export type CartLine = {
  id: string;
  slug: string;
  name: string;
  price: number;
  image: string;
  size: string;
  color: string;
  qty: number;
};

type CartSnapshot = { cart: CartLine[]; coupon: string | null };

type ShopState = {
  cart: CartLine[];
  cartOpen: boolean;
  coupon: string | null;
  /** User id whose cart is currently loaded (null = guest / signed out). */
  ownerId: string | null;
  /** Bearer token used to sync the signed-in user's cart with the server. */
  syncToken: string | null;
  cartReady: boolean;
  wishlist: string[];
  addToCart: (line: Omit<CartLine, "id">) => void;
  toggleWishlist: (slug: string) => void;
  /** Replace the whole cart (used by Buy now / bundle direct checkout). */
  replaceCart: (lines: Omit<CartLine, "id">[]) => void;
  removeLine: (id: string) => void;
  clearCart: () => void;
  setCartOpen: (open: boolean) => void;
  applyCoupon: (code: string) => boolean;
  /** Load (and optionally merge the guest cart into) a signed-in user's cart. */
  loadUserCart: (
    token: string,
    userId: string,
    options?: { mergeGuest?: boolean },
  ) => Promise<void>;
  /** Clear every trace of the previous account's cart from memory + storage. */
  clearForLogout: () => void;
};

export const COUPONS: Record<string, number> = { NOIR10: 0.1, ATELIER20: 0.2 };

let syncTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * One piece per product: drops duplicate product slugs (first line wins) and
 * forces every quantity to 1. Also rebuilds the line id from its variant.
 */
function normalizeCart(lines: CartLine[]): CartLine[] {
  const seenSlugs = new Set<string>();
  const normalized: CartLine[] = [];
  for (const line of lines) {
    if (!line || typeof line.slug !== "string" || seenSlugs.has(line.slug)) continue;
    seenSlugs.add(line.slug);
    normalized.push({
      ...line,
      id: `${line.slug}-${line.size}-${line.color}`,
      qty: 1,
    });
  }
  return normalized;
}

function mergeCarts(base: CartLine[], extra: CartLine[]): CartLine[] {
  return normalizeCart([...base, ...extra]);
}

function queueSync() {
  if (typeof window === "undefined") return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    const { syncToken, ownerId, cart, coupon } = useShop.getState();
    if (!syncToken || !ownerId) return;
    void apiFetch("/cart", {
      method: "PUT",
      token: syncToken,
      body: { cart, coupon },
    }).catch(() => {
      // Keep local state; the next change or login will retry the sync.
    });
  }, 250);
}

export const useShop = create<ShopState>()(
  persist(
    (set, get) => ({
      cart: [],
      cartOpen: false,
      coupon: null,
      ownerId: null,
      syncToken: null,
      cartReady: false,
      wishlist: [],
      toggleWishlist: (slug) =>
        set((s) => ({
          wishlist: s.wishlist.includes(slug)
            ? s.wishlist.filter((w) => w !== slug)
            : [...s.wishlist, slug],
        })),
      addToCart: (line) => {
        set((s) => {
          const key = `${line.slug}-${line.size}-${line.color}`;
          // A product can only be in the cart once — never add a duplicate or
          // bump its quantity. Open the cart so the customer can see it.
          if (s.cart.some((l) => l.slug === line.slug)) {
            return { cartOpen: true, cart: s.cart };
          }
          return {
            cartOpen: true,
            cart: [...s.cart, { ...line, id: key, qty: 1 }],
          };
        });
        queueSync();
      },
      replaceCart: (lines) => {
        const cart = normalizeCart(
          lines.map((line) => ({
            ...line,
            id: `${line.slug}-${line.size}-${line.color}`,
            qty: 1,
          })),
        );
        set({ cart, coupon: null, cartOpen: false });
        queueSync();
      },
      removeLine: (id) => {
        set((s) => ({ cart: s.cart.filter((l) => l.id !== id) }));
        queueSync();
      },
      clearCart: () => {
        set({ cart: [], coupon: null });
        queueSync();
      },
      setCartOpen: (cartOpen) => set({ cartOpen }),
      applyCoupon: (code) => {
        const key = code.trim().toUpperCase();
        if (COUPONS[key]) {
          set({ coupon: key });
          queueSync();
          return true;
        }
        return false;
      },
      loadUserCart: async (token, userId, options) => {
        const wasGuest = get().ownerId === null;
        const guestCart =
          options?.mergeGuest && wasGuest ? get().cart.map((line) => ({ ...line })) : [];
        const guestCoupon = options?.mergeGuest && wasGuest ? get().coupon : null;

        // Switching directly from another account: drop the previous account's data.
        if (!wasGuest && get().ownerId !== userId) {
          set({ cart: [], coupon: null, cartOpen: false });
        }
        set({ syncToken: token, ownerId: userId, cartReady: false });

        try {
          const data = await apiFetch<CartSnapshot>("/cart", { token });
          const state = get();
          // A newer login/logout happened while this request was in flight.
          if (state.syncToken !== token || state.ownerId !== userId) return;

          let cart = normalizeCart(Array.isArray(data.cart) ? data.cart : []);
          let coupon = data.coupon ?? null;
          const needsPush = guestCart.length > 0 || Boolean(guestCoupon);
          if (guestCart.length > 0) cart = mergeCarts(cart, guestCart);
          if (!coupon && guestCoupon) coupon = guestCoupon;

          set({ cart, coupon, cartReady: true });
          if (needsPush) {
            void apiFetch("/cart", {
              method: "PUT",
              token,
              body: { cart, coupon },
            }).catch(() => {});
          }
        } catch {
          const state = get();
          if (state.syncToken === token && state.ownerId === userId) {
            set({ cartReady: true });
          }
        }
      },
      clearForLogout: () => {
        if (syncTimer) {
          clearTimeout(syncTimer);
          syncTimer = null;
        }
        set({
          cart: [],
          coupon: null,
          cartOpen: false,
          ownerId: null,
          syncToken: null,
          cartReady: false,
        });
      },
    }),
    {
      name: "maison-noir-shop",
      // Never persist transient UI state: an open cart drawer would cover the
      // page with its blur overlay on reload and block all clicks/typing.
      partialize: (state) => ({ cart: state.cart, coupon: state.coupon, wishlist: state.wishlist }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<ShopState>;
        return {
          ...current,
          ...saved,
          cart: normalizeCart(Array.isArray(saved.cart) ? saved.cart : []),
          wishlist: Array.isArray(saved.wishlist) ? saved.wishlist : [],
          cartOpen: false,
          // Ownership/session flags are never restored from storage; auth
          // rehydration reloads the signed-in user's cart from the server.
          ownerId: null,
          syncToken: null,
        };
      },
    },
  ),
);

export const cartSubtotal = (cart: CartLine[]) => cart.reduce((sum, l) => sum + l.price * l.qty, 0);

export const cartCount = (cart: CartLine[]) => cart.reduce((n, l) => n + l.qty, 0);
