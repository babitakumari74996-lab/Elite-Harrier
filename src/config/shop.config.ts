/**
 * Central shop configuration — the ONLY place client-specific data lives.
 *
 * This repo is a template clone. To onboard a new client, duplicate the repo,
 * then edit THIS FILE only (plus render.yaml + .env.example). Components read
 * every client detail from here — never hardcode shop data in JSX/TSX.
 *
 * NOTE ON ENV OVERRIDES: each value falls back to the VITE_* env var when set
 * at build time (Render dashboard → Environment). Keep the names EXACTLY as
 * written here — env var names are case-sensitive on Render (BUG 4.4).
 */

const env = import.meta.env as Record<string, string | undefined>;

export const shopConfig = {
  /** Display name — shown in nav logo, footer, page titles, JSON-LD. */
  shopName: env["VITE_SHOP_NAME"]?.trim() || "Forever, Style Icon",

  /** Short brand line — used in hero subtitle and footer blurb. */
  tagline:
    env["VITE_SHOP_TAGLINE"]?.trim() ||
    "Trendy women's western wear, co-ord sets, kurtis & festive fashion",

  tagline_footer:
    env["VITE_SHOP_TAGLINE"]?.trim() ||
    "Forever The Style Icon is a women's fashion retail brand in Adajan and Mota Varachha, Surat, specialising in trendy western wear, co-ord sets, party dresses, kurtis, and festive ethnic wear with all-India delivery.",

  /** Year the store was founded — used in the "House" story. */
  foundedYear: env["VITE_SHOP_FOUNDED_YEAR"] ?? "2019",

  /** Brand accent — primary color from brand identity. */
  primaryColor: "#1A1A1A",
  /** Secondary brand color — complementary shade. */
  secondaryColor: "#FFFFFF",

  /**
   * WhatsApp number — DIGITS ONLY + country code (91XXXXXXXXXX format).
   * No "+", no spaces, no dashes or the wa.me link breaks (BUG 4.2).
   * Official studio contact.
   */
  whatsappNumber: env["VITE_WHATSAPP_NUMBER"]?.trim() || "+91 97230 64405",

  /** Instagram handle (no "@" required in value, kept for display). */
  instagramHandle: env["VITE_INSTAGRAM_HANDLE"] ?? "foreverthestyle",

  /** Public contact email — footer, account profile, JSON-LD. */
  contactEmail: env["VITE_CONTACT_EMAIL"] ?? "support@foreverthestyle.in",

  /** Deployed site URL — JSON-LD `sameAs` + OG URL. */
  websiteUrl:
    env["VITE_WEBSITE_URL"] ?? "https://www.instagram.com/foreverthestyle/",

  /**
   * Products: this template ships a STATIC catalog in `src/lib/products.ts`
   * (no backend — static frontend only). Products live in that file because
   * they need bundled image imports; components consume them via the
   * `products` export. Swap the file contents to change the catalog.
   */
  productsSource: "static", // "static" (no backend in this repo)

  /** Store location — footer "Visit the store" + JSON-LD. */
  address: {
    street:
      env["VITE_SHOP_STREET"] ??
      "U-1/2/3, Silver Spring, Opp. Shree Ram Petrol Pump",
    locality: env["VITE_SHOP_LOCALITY"] ?? "Anand Mahal Road, Adajan",
    city: env["VITE_SHOP_CITY"] ?? "Surat",
    region: env["VITE_SHOP_REGION"] ?? "Gujarat",
    postalCode: env["VITE_SHOP_POSTAL"] ?? "395009",
    country: "India",
  },

  /**
   * Google Maps listing link — used by the "Find us on Map" button.
   */
  googleMapsUrl:
    env["VITE_GOOGLE_MAPS_URL"] ??
    "https://www.google.com/maps/place/FOREVER+%22the+style+icon%22/@21.1953499,72.7955328,17z/data=!3m1!4b1!4m6!3m5!1s0x3be04d0a1243898b:0x2023c0f114abd22f!8m2!3d21.1953449!4d72.7981077!16s%2Fg%2F11h0b5gqwv?entry=ttu&g_ep=EgoyMDI2MTIxNi4wIKXMDSoASAFQAw%3D%3D",

  /** Google Maps embed (iframe) URL — leave "" until an embed link is provided. */
  googleMapsEmbedUrl: env["VITE_GOOGLE_MAPS_EMBED_URL"] ?? "",

  /** Display phone (spaces fine) + tel: href (digits only). */
  phone: "+91 97230 64405",
  phoneHref: "+919723064405",

  /** Opening hours line — footer + boutiques. */
  hours: env["VITE_SHOP_HOURS"] ?? "Mon – Sun · 10:00 AM - 9:00 PM",

  /** Geo coordinates for JSON-LD — approximate for Anand Mahal Road, Adajan, Surat. */
  lat: 21.1959,
  lng: 72.7933,

  /** Hero headline — first line white, second line gold italic. */
  hero: {
    part1: "Forever The",
    part2: "Style Icon",
  },

  /**
   * Today's Fashion configuration — when set, replaces the default shop
   * configuration for a "Today's Fashion" brand setup. All values fall back
   * to the shopConfig defaults when empty strings are provided.
   */
  todayFashion: {
    /** Enable Today's Fashion brand mode. */
    enabled: env["VITE_TODAY_FASHION_ENABLED"] !== "false",
    /** Display name — shown in nav logo, footer, page titles, JSON-LD. */
    shopName: env["VITE_TODAY_FASHION_SHOP_NAME"] ?? "Forever The Style Icon",
    /** City — used in page titles and descriptions. */
    city: env["VITE_TODAY_FASHION_CITY"] ?? "Surat",
    /** Street address — footer "Visit the store". */
    street:
      env["VITE_TODAY_FASHION_STREET"] ??
      "U-1/2/3, Silver Spring, Opp. Shree Ram Petrol Pump",
    /** Locality — used in full address. */
    locality:
      env["VITE_TODAY_FASHION_LOCALITY"] ?? "Anand Mahal Road, Adajan",
    /** Region — used in full address. */
    region: env["VITE_TODAY_FASHION_REGION"] ?? "Gujarat",
    /** Postal code. */
    postalCode: env["VITE_TODAY_FASHION_POSTAL"] ?? "395009",
    /** Country. */
    country: "India",
    /** Google Maps URL. */
    googleMapsUrl:
      env["VITE_TODAY_FASHION_GOOGLE_MAPS_URL"] ??
      "https://www.google.com/maps/place/FOREVER+%22the+style+icon%22/@21.1953499,72.7955328,17z/data=!3m1!4b1!4m6!3m5!1s0x3be04d0a1243898b:0x2023c0f114abd22f!8m2!3d21.1953449!4d72.7981077!16s%2Fg%2F11h0b5gqwv?entry=ttu&g_ep=EgoyMDI2MTIxNi4wIKXMDSoASAFQAw%3D%3D",
    /** Contact email. */
    contactEmail:
      env["VITE_TODAY_FASHION_CONTACT_EMAIL"] ?? "support@foreverthestyle.in",
    /** Instagram handle. */
    instagramHandle:
      env["VITE_TODAY_FASHION_INSTAGRAM_HANDLE"] ?? "foreverthestyle",
    /** WhatsApp number. */
    whatsappNumber:
      env["VITE_TODAY_FASHION_WHATSAPP_NUMBER"] ?? "919723064405",
    /** Opening hours. */
    hours:
      env["VITE_TODAY_FASHION_HOURS"] ?? "Mon – Sun · 10:00 – 21:00",
    /** Latitude for JSON-LD. */
    lat: env["VITE_TODAY_FASHION_LAT"]
      ? parseFloat(env["VITE_TODAY_FASHION_LAT"])
      : 21.1959,
    /** Longitude for JSON-LD. */
    lng: env["VITE_TODAY_FASHION_LNG"]
      ? parseFloat(env["VITE_TODAY_FASHION_LNG"])
      : 72.7933,
  } as const,
} as const;

/** Short hand for components: shopName + city for descriptions. */
export const shop = {
  name:
    shopConfig.todayFashion.enabled && shopConfig.todayFashion.shopName
      ? shopConfig.todayFashion.shopName
      : shopConfig.shopName,
  city:
    shopConfig.todayFashion.enabled && shopConfig.todayFashion.city
      ? shopConfig.todayFashion.city
      : shopConfig.address.city,
  tagline:
    shopConfig.todayFashion.enabled && shopConfig.todayFashion.shopName
      ? `${shopConfig.todayFashion.shopName} — Fashion Store in ${shopConfig.todayFashion.city}`
      : shopConfig.tagline,
  fullAddress:
    shopConfig.todayFashion.enabled && shopConfig.todayFashion.shopName
      ? `${shopConfig.todayFashion.street}, ${shopConfig.todayFashion.locality}, ${shopConfig.todayFashion.city}, ${shopConfig.todayFashion.region} ${shopConfig.todayFashion.postalCode}, ${shopConfig.todayFashion.country}`
      : `${shopConfig.address.street}, ${shopConfig.address.locality}, ${shopConfig.address.city}, ${shopConfig.address.region} ${shopConfig.address.postalCode}, ${shopConfig.address.country}`,
} as const;
