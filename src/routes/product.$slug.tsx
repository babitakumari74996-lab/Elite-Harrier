import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { motion } from "motion/react";
import { Share2, RotateCw, Heart, Truck, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { fetchProductBySlug, getFallbackProduct, useCatalog } from "@/lib/catalog";
import { formatPrice, type Product } from "@/lib/products";
import { useShop } from "@/store/shop";
import { shopConfig } from "@/config/shop.config";
import { ProductCard } from "@/components/site/ProductCard";
import { Reveal } from "@/components/site/Reveal";
import { ShareDialog } from "@/components/site/ShareDialog";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/product/$slug")({
  loader: async ({ params }) => {
    let product: Product | null = null;
    try {
      product = await fetchProductBySlug(params.slug);
    } catch {
      product = getFallbackProduct(params.slug) ?? null;
    }
    if (!product) throw notFound();
    return { product };
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) {
      return {
        meta: [
          { title: `${shopConfig.shopName} piece unavailable` },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const p = loaderData.product;
    return {
      meta: [
        { title: `${p.name} — ${shopConfig.shopName}` },
        { name: "description", content: p.description },
        { property: "og:title", content: `${p.name} — ${shopConfig.shopName}` },
        { property: "og:description", content: p.description },
        { property: "og:type", content: "product" },
        { property: "og:url", content: `/product/${params.slug}` },
      ],
      links: [{ rel: "canonical", href: `/product/${params.slug}` }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Product",
            name: p.name,
            description: p.description,
            brand: { "@type": "Brand", name: shopConfig.shopName },
            offers: {
              "@type": "Offer",
              price: p.price,
              priceCurrency: "INR",
              availability:
                typeof p.stock === "number" && p.stock <= 0
                  ? "https://schema.org/OutOfStock"
                  : "https://schema.org/InStock",
            },
          }),
        },
      ],
    };
  },
  component: ProductPage,
});

function ProductPage() {
  const { product } = Route.useLoaderData() as { product: Product };
  const addToCart = useShop((s) => s.addToCart);
  const replaceCart = useShop((s) => s.replaceCart);
  const setCartOpen = useShop((s) => s.setCartOpen);
  const wishlist = useShop((s) => s.wishlist);
  const toggleWishlist = useShop((s) => s.toggleWishlist);
  const inCart = useShop((s) => s.cart.some((l) => l.slug === product.slug));
  const navigate = useNavigate();
  const { products } = useCatalog();
  const colors =
    product.colors?.length > 0 ? product.colors : [{ name: "Obsidian", hex: "#111111" }];
  const sizes = product.sizes?.length ? product.sizes : ["One Size"];

  const [size, setSize] = useState<string | null>(null);
  const [colorIndex, setColorIndex] = useState(0);
  const [active, setActive] = useState(0);
  const [spin, setSpin] = useState(0);
  const [zoom, setZoom] = useState({ on: false, x: 50, y: 50 });
  const [shareOpen, setShareOpen] = useState(false);
  const selectedColor = colors[colorIndex] ?? colors[0];
  const color = selectedColor?.name ?? "Obsidian";
  const colorImages = selectedColor
    ? [selectedColor.image, ...(selectedColor.gallery ?? [])].filter(
        (src): src is string => Boolean(src && src.trim()),
      )
    : [];
  const gallery =
    colorImages.length > 0
      ? Array.from(new Set(colorImages))
      : product.gallery?.length
        ? product.gallery
        : [product.image];
  const mainImage = selectedColor?.image?.trim() || product.image;
  const saved = wishlist.includes(product.slug);
  const outOfStock = typeof product.stock === "number" && product.stock <= 0;
  const related = products.filter((p) => p.id !== product.id).slice(0, 4);
  const bundleProducts = [product, ...related.slice(0, 2)];
  const bundleOutOfStock = bundleProducts.some(
    (p) => typeof p.stock === "number" && p.stock <= 0,
  );
  const bundleTotal = bundleProducts.reduce((sum, p) => sum + p.price, 0);

  const checkoutBundle = () => {
    // Checkout should contain exactly the three styled pieces.
    replaceCart(
      bundleProducts.map((p) => {
        const isCurrent = p.id === product.id;
        const chosenSize =
          isCurrent && size ? size : p.sizes.includes("M") ? "M" : (p.sizes[0] ?? "One Size");
        const chosenColor = isCurrent ? color : (p.colors[0]?.name ?? "Obsidian");
        return {
          slug: p.slug,
          name: p.name,
          price: p.price,
          image: p.image,
          size: chosenSize,
          color: chosenColor,
          qty: 1,
        };
      }),
    );
    toast.success("3 pieces added — complete your order");
    void navigate({ to: "/checkout" });
  };

  const addCurrentToCart = () => {
    if (inCart) {
      setCartOpen(true);
      return;
    }
    if (!size) {
      toast.error("Please select a size");
      return;
    }
    addToCart({
      slug: product.slug,
      name: product.name,
      price: product.price,
      image: mainImage,
      size,
      color,
      qty: 1,
    });
    toast.success(`${product.name} added to your cart`);
  };

  const buyNow = () => {
    if (!size) {
      toast.error("Please select a size");
      return;
    }
    // Buy now checks out this single product directly (not the cart).
    replaceCart([
      {
        slug: product.slug,
        name: product.name,
        price: product.price,
        image: mainImage,
        size,
        color,
        qty: 1,
      },
    ]);
    void navigate({ to: "/checkout" });
  };

  return (
    <div className="pt-28 md:pt-32">
      <nav aria-label="Breadcrumb" className="mx-auto max-w-[1600px] px-5 py-6 md:px-10">
        <ol className="flex gap-2 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          <li>
            <Link to="/" className="hover:text-gold">
              Home
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link to="/shop" className="hover:text-gold">
              Shop
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li className="text-foreground">{product.name}</li>
        </ol>
      </nav>

      <div className="mx-auto grid max-w-[1600px] gap-12 px-5 pb-7 md:px-10 lg:grid-cols-[1.25fr_1fr] lg:gap-20">
        {/* Gallery */}
        <div>
          <div
            className="relative aspect-[4/5] overflow-hidden bg-surface-2"
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setZoom({
                on: true,
                x: ((e.clientX - r.left) / r.width) * 100,
                y: ((e.clientY - r.top) / r.height) * 100,
              });
            }}
            onMouseLeave={() => setZoom((z) => ({ ...z, on: false }))}
          >
            <motion.img
              key={active}
              initial={{ opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              src={gallery[active] ?? product.image}
              alt={`${product.name}, view ${active + 1}`}
              style={{
                transformOrigin: `${zoom.x}% ${zoom.y}%`,
                transform: `rotateY(${spin}deg) scale(${zoom.on ? 1.7 : 1})`,
              }}
              className="size-full object-cover transition-transform duration-500"
            />
          </div>

          <div className="mt-4 flex gap-3">
            {gallery.map((g, i) => (
              <button
                key={i}
                onClick={() => setActive(i)}
                aria-label={`View image ${i + 1}`}
                className={cn(
                  "size-20 overflow-hidden border transition-colors",
                  active === i ? "border-gold" : "border-border",
                )}
              >
                <img src={g} alt="" loading="lazy" className="size-full object-cover" />
              </button>
            ))}
          </div>
        </div>

        {/* Purchase panel */}
        <div className="lg:sticky lg:top-28 lg:h-fit">
          {product.badge && <p className="eyebrow text-gold">{product.badge}</p>}
          <h1 className="mt-4 font-display text-[clamp(2rem,4.5vw,3.5rem)] leading-[1.05]">
            {product.name}
          </h1>
          <p className="mt-4 flex flex-wrap items-center gap-3 font-display text-xl">
            {formatPrice(product.price)}
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <span className="text-sm text-muted-foreground line-through">
                {formatPrice(product.compareAtPrice)}
              </span>
            )}
          </p>
          {outOfStock && (
            <p
              role="status"
              className="mt-4 inline-flex items-center gap-2 border border-amber-400/50 bg-amber-400/10 px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.25em] text-amber-300"
            >
              Out of stock
            </p>
          )}
          <p className="mt-6 max-w-md text-sm leading-relaxed text-muted-foreground">
            {product.description}
          </p>

          <div className="mt-10">
            <p className="eyebrow">Colour — {color}</p>
            <div className="mt-4 flex gap-3">
              {colors.map((c, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setColorIndex(i);
                    setActive(0);
                  }}
                  aria-label={c.name}
                  aria-pressed={colorIndex === i}
                  className={cn(
                    "size-8 rounded-full border-2 transition-transform hover:scale-110",
                    colorIndex === i ? "border-gold" : "border-border",
                  )}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          <div className="mt-8">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Size</p>
              <button className="text-[11px] uppercase tracking-widest text-muted-foreground hover:text-gold">
                Size guide
              </button>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {sizes.map((s) => (
                <button
                  key={s}
                  onClick={() => setSize(s)}
                  aria-pressed={size === s}
                  className={cn(
                    "min-h-11 min-w-14 border px-4 text-xs uppercase tracking-widest transition-colors",
                    size === s
                      ? "border-gold text-gold"
                      : "border-border text-muted-foreground hover:border-foreground/50",
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 hidden flex-wrap items-center gap-4 md:flex">
            {outOfStock ? (
              <>
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="min-w-[150px] flex-1 cursor-not-allowed border border-border bg-surface-2/60 px-4 py-4 font-display text-[0.7rem] uppercase tracking-[0.3em] text-muted-foreground"
                >
                  Out of stock
                </button>
                {inCart && (
                  <button
                    type="button"
                    onClick={() => setCartOpen(true)}
                    className="min-w-[150px] cursor-pointer border border-gold/60 px-4 py-4 font-display text-[0.7rem] uppercase tracking-[0.3em] text-gold transition-colors hover:bg-gold hover:text-background"
                  >
                    View in cart
                  </button>
                )}
              </>
            ) : inCart ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setCartOpen(true)}
                className="min-w-[150px] flex-1 cursor-pointer border border-gold bg-gold/10 py-4 font-display text-[0.7rem] uppercase tracking-[0.3em] text-gold transition-colors hover:bg-gold hover:text-background"
              >
                View in cart
              </motion.button>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={addCurrentToCart}
                className="min-w-[150px] flex-1 cursor-pointer bg-foreground py-4 font-display text-[0.7rem] uppercase tracking-[0.3em] text-background transition-colors hover:bg-gold"
              >
                Add to cart
              </motion.button>
            )}
            {!outOfStock && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={buyNow}
                className="min-w-[150px] flex-1 cursor-pointer bg-gold py-4 font-display text-[0.7rem] uppercase tracking-[0.3em] text-background transition-colors hover:bg-gold/90"
              >
                Buy now
              </motion.button>
            )}
          </div>

          <div className="mt-5 flex gap-6">
            <button
              type="button"
              onClick={() => toggleWishlist(product.slug)}
              className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-muted-foreground hover:text-gold"
            >
              <Heart className={cn("size-3.5", saved && "fill-gold text-gold")} />
              {saved ? "Saved" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-muted-foreground hover:text-gold"
            >
              <Share2 className="size-3.5" /> Share
            </button>
          </div>

          <div className="mt-8 flex flex-wrap gap-6 border-y border-border py-5 text-[11px] uppercase tracking-widest text-muted-foreground">
            <span className="flex items-center gap-2">
              <Truck className="size-3.5 text-gold" /> Free shipping
            </span>
            <span className="flex items-center gap-2">
              <ShieldCheck className="size-3.5 text-gold" /> Lifetime repair
            </span>
          </div>

          <Accordion type="single" collapsible className="mt-4">
            <AccordionItem value="details">
              <AccordionTrigger className="font-display text-sm uppercase tracking-[0.2em]">
                Composition & care
              </AccordionTrigger>
              <AccordionContent>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  {product.details.map((d) => (
                    <li key={d}>— {d}</li>
                  ))}
                </ul>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="shipping">
              <AccordionTrigger className="font-display text-sm uppercase tracking-[0.2em]">
                Shipping & returns
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground">
                Complimentary express shipping worldwide on orders over ₹500. Returns accepted
                within 30 days, unworn with the atelier seal intact.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </div>

      {/* Frequently bought together */}
      <section className="mx-auto max-w-[1600px] border-t border-border px-5 py-20 md:px-10">
        <Reveal>
          <p className="eyebrow">Styled together</p>
          <div className="mt-8 flex flex-wrap items-center gap-6">
            {bundleProducts.map((p, i) => (
              <div key={p.id} className="flex items-center gap-6">
                {i > 0 && <span className="font-display text-2xl text-gold">+</span>}
                <img src={p.image} alt={p.name} loading="lazy" className="h-28 w-24 object-cover" />
              </div>
            ))}
            <button
              type="button"
              onClick={checkoutBundle}
              disabled={bundleOutOfStock}
              title={
                bundleOutOfStock
                  ? "One of these pieces is out of stock"
                  : `Checkout all three pieces for ${formatPrice(bundleTotal)}`
              }
              aria-label={`Checkout all three pieces for ${formatPrice(bundleTotal)}`}
              className="ml-auto flex items-center justify-center bg-gold px-8 py-4 text-background transition-colors hover:bg-gold/90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span className="font-display text-2xl">{formatPrice(bundleTotal)}</span>
            </button>
          </div>
        </Reveal>
      </section>

      {/* Related */}
      <section className="mx-auto max-w-[1600px] px-5 pb-32 md:px-10">
        <Reveal className="mb-12">
          <p className="eyebrow">You may also like</p>
        </Reveal>
        <div className="grid grid-cols-2 gap-x-5 gap-y-14 lg:grid-cols-4">
          {related.map((p, i) => (
            <ProductCard key={p.id} product={p} index={i} />
          ))}
        </div>
      </section>

      {/* Mobile fixed purchase bar (replaces the site bottom nav on product pages) */}
      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background/95 px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3 backdrop-blur-md md:hidden">
        <div className="flex items-center gap-3">
          {outOfStock ? (
            <>
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="min-h-12 flex-1 cursor-not-allowed border border-border bg-surface-2/60 px-4 font-display text-[0.7rem] uppercase tracking-[0.25em] text-muted-foreground"
              >
                Out of stock
              </button>
              {inCart && (
                <button
                  type="button"
                  onClick={() => setCartOpen(true)}
                  className="min-h-12 flex-1 cursor-pointer border border-gold/60 px-4 font-display text-[0.7rem] uppercase tracking-[0.25em] text-gold"
                >
                  View in cart
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={addCurrentToCart}
                className={
                  inCart
                    ? "min-h-12 flex-1 cursor-pointer border border-gold bg-gold/10 px-4 font-display text-[0.7rem] uppercase tracking-[0.25em] text-gold"
                    : "min-h-12 flex-1 cursor-pointer border border-gold px-4 font-display text-[0.7rem] uppercase tracking-[0.25em] text-gold"
                }
              >
                {inCart ? "View in cart" : "Add to cart"}
              </button>
              <button
                type="button"
                onClick={buyNow}
                className="min-h-12 flex-1 cursor-pointer bg-gold px-4 font-display text-[0.7rem] uppercase tracking-[0.25em] text-background transition-colors hover:bg-gold/90"
              >
                Buy now
              </button>
            </>
          )}
        </div>
      </div>

      <ShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        url={typeof window !== "undefined" ? window.location.href : `/product/${product.slug}`}
        title={product.name}
      />
    </div>
  );
}
