const ALLOWED_COUPONS = new Set(["NOIR10", "ATELIER20"]);

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

function sanitizeCart(rawCart) {
  if (!Array.isArray(rawCart)) throw badRequest("Cart must be a list of items");
  if (rawCart.length > 50) throw badRequest("Cart has too many items");

  const seenSlugs = new Set();
  const cart = [];

  rawCart.forEach((raw, index) => {
    const id = String(raw?.id ?? "").trim();
    const slug = String(raw?.slug ?? "").trim();
    const name = String(raw?.name ?? "").trim();
    const image = String(raw?.image ?? "").trim();
    const size = String(raw?.size ?? "").trim();
    const color = String(raw?.color ?? "").trim();
    const price = Number(raw?.price);
    const qty = Number(raw?.qty);

    if (!id || !slug || !name || !size || !color) {
      throw badRequest(`Cart item ${index + 1} is missing details`);
    }
    if (id.length > 200 || slug.length > 120 || name.length > 200 || image.length > 2000) {
      throw badRequest(`Cart item ${index + 1} is too long`);
    }
    if (!Number.isFinite(price) || price < 0) {
      throw badRequest(`Cart item ${index + 1} has an invalid price`);
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      throw badRequest(`Cart item ${index + 1} has an invalid quantity`);
    }

    // One piece per product: ignore duplicate product slugs and always store qty 1.
    if (seenSlugs.has(slug)) return;
    seenSlugs.add(slug);
    cart.push({ id, slug, name, price, image, size, color, qty: 1 });
  });

  return cart;
}

export async function getCart(req, res, next) {
  try {
    res.json({ cart: req.user.cart || [], coupon: req.user.cartCoupon || null });
  } catch (err) {
    next(err);
  }
}

export async function saveCart(req, res, next) {
  try {
    const cart = sanitizeCart(req.body?.cart ?? []);
    const rawCoupon = req.body?.coupon;
    let coupon = null;
    if (rawCoupon) {
      const code = String(rawCoupon).trim().toUpperCase();
      if (ALLOWED_COUPONS.has(code)) coupon = code;
    }

    req.user.cart = cart;
    req.user.cartCoupon = coupon;
    await req.user.save();

    res.json({ cart: req.user.cart, coupon: req.user.cartCoupon || null });
  } catch (err) {
    next(err);
  }
}
