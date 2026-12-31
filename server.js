import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { connectDB } from "./config/db.js";
import authRoutes from "./routes/auth.js";
import cartRoutes from "./routes/cart.js";
import orderRoutes from "./routes/orders.js";
import paymentRoutes from "./routes/payments.js";
import productRoutes from "./routes/products.js";
import adminRoutes from "./routes/admin.js";
import { ensureDefaultProducts } from "./controllers/productController.js";

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const UPLOADS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "uploads");

// Origins are normalized to scheme://host[:port] so values like
// "https://example.com/" (trailing slash) still match the browser's Origin
// header, which never includes a trailing slash.
function normalizeOrigin(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  try {
    // Accept values with or without a scheme (e.g. VERCEL_URL).
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
    return new URL(withScheme).origin.toLowerCase();
  } catch {
    return raw.replace(/\/+$/, "").toLowerCase();
  }
}

const allowedOrigins = (process.env.CLIENT_URL ||
  "http://localhost:8080,http://localhost:5173"
)
  .split(",")
  .map(normalizeOrigin)
  .filter(Boolean);

// Vercel exposes deployment URLs as env vars — allow them automatically so
// preview/production deployments work even if CLIENT_URL is not updated.
for (const value of [
  process.env.VERCEL_URL,
  process.env.VERCEL_BRANCH_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
]) {
  const origin = normalizeOrigin(value);
  if (origin) allowedOrigins.push(origin);
}

const CORS_OPTIONS = {
  origin: true,
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

// CORS: allow configured origins, same-origin requests, and credentials.
app.use(
  cors((req, callback) => {
    const origin = req.headers.origin;
    // allow same-origin / curl / server-to-server (no Origin header)
    if (!origin) return callback(null, CORS_OPTIONS);

    const normalized = normalizeOrigin(origin);
    const requestHost = String(req.headers["x-forwarded-host"] || req.headers.host || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    let originHost = "";
    try {
      originHost = new URL(origin).host.toLowerCase();
    } catch {
      // Malformed Origin header — fall through to rejection.
    }
    const isSameOrigin = Boolean(requestHost) && originHost === requestHost;

    if (isSameOrigin || allowedOrigins.includes(normalized)) {
      return callback(null, CORS_OPTIONS);
    }

    const err = new Error(`Origin ${origin} is not allowed by CORS`);
    err.status = 403;
    callback(err);
  }),
);

// Security headers + force HTTPS for non-local production hosts.
app.use((req, res, next) => {
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "")
    .split(",")[0]
    .trim();
  const isLocalHost = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const isProductionBehindProxy = Boolean(forwardedProto) || process.env.NODE_ENV === "production";
  if (
    !isLocalHost &&
    isProductionBehindProxy &&
    (forwardedProto === "http" || (req.protocol === "http" && process.env.NODE_ENV === "production"))
  ) {
    res.redirect(301, `https://${host}${req.originalUrl}`);
    return;
  }

  res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

// parse JSON bodies (base64 image uploads can be up to ~8MB)
app.use(express.json({ limit: "8mb" }));

// Serve uploaded product images (stored in ./uploads)
app.use(
  "/api/uploads",
  express.static(UPLOADS_DIR, {
    fallthrough: true,
    maxAge: "7d",
  }),
);

// Proxy Google profile photos through our own origin so admin order cards
// always show the exact Google avatar even if the browser blocks Google hosts.
app.get("/api/avatar", async (req, res) => {
  const raw = String(req.query.url ?? "").trim();
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    res.status(400).json({ message: "Invalid avatar URL" });
    return;
  }
  const host = parsed.hostname.toLowerCase();
  if (
    parsed.protocol !== "https:" ||
    !/^lh\d\.googleusercontent\.com$/.test(host)
  ) {
    res.status(400).json({ message: "Unsupported avatar host" });
    return;
  }
  try {
    const upstream = await fetch(parsed.toString(), {
      headers: { Accept: "image/*" },
    });
    if (!upstream.ok) {
      res.status(404).json({ message: "Avatar not found" });
      return;
    }
    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      res.status(502).json({ message: "Invalid avatar response" });
      return;
    }
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.send(buffer);
  } catch {
    res.status(502).json({ message: "Could not load avatar" });
  }
});



// --- API routes ---

// Visiting the API root in a browser redirects to the storefront
app.get("/", (_req, res) => {
  res.redirect(allowedOrigins[0] || "http://localhost:8080");
});

app.get("/api", (_req, res) => {
  res.json({
    name: "K2 Ladies API",
    version: "1.0.0",
    endpoints: [
      "/api/health",
      "POST /api/auth/register",
      "POST /api/auth/login",
      "POST /api/auth/google",
      "GET /api/auth/me",
      "PUT /api/auth/profile",
      "GET /api/cart",
      "PUT /api/cart",
      "GET /api/orders",
      "POST /api/orders",
      "GET /api/orders/:id",
      "GET /api/orders/:id/invoice?item=0",
      "POST /api/payments/razorpay/order",
      "POST /api/payments/razorpay/verify",
      "GET /api/products",
      "GET /api/products/:slug",
      "GET /api/admin/products",
      "POST /api/admin/products",
      "PATCH /api/admin/products/:id",
      "DELETE /api/admin/products/:id",
      "POST /api/admin/uploads",
      "GET /api/admin/orders",
      "PATCH /api/admin/orders/:id",
      "DELETE /api/admin/orders/:id",
    ],
  });
});

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "k2-ladies-api",
    database: "unknown",
    uptime: Math.round(process.uptime()),
  });
});

// All remaining API routes need a live database connection
app.use("/api", (_req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({
      message: "Database is not connected. Check MONGODB_URI in .env and server logs.",
    });
    return;
  }
  next();
});

app.use("/api/auth", authRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/products", productRoutes);
app.use("/api/admin", adminRoutes);

// Unknown API routes
app.use("/api", (_req, res) => {
  res.status(404).json({ message: "API route not found" });
});

// Error handler
app.use((err, _req, res, _next) => {
  if (err?.name === "ValidationError") {
    const first = Object.values(err.errors || {})[0];
    res.status(400).json({ message: first?.message || "Validation failed" });
    return;
  }
  if (err?.name === "CastError") {
    res.status(400).json({ message: "Invalid identifier" });
    return;
  }
  if (err?.code === 11000) {
    res.status(409).json({
      message: err?.keyPattern?.email
        ? "An account with this email already exists"
        : "Duplicate value already exists",
    });
    return;
  }
  if (err?.type === "entity.parse.failed") {
    res.status(400).json({ message: "Invalid JSON body" });
    return;
  }
  if (err?.type === "entity.too.large") {
    res.status(413).json({ message: "Uploaded file is too large (max 8MB)" });
    return;
  }

  const status = Number(err?.status) || 500;
  // Client errors (bad input, validation, 401/404, etc.) are expected API
  // responses — only log unexpected server failures.
  if (status >= 500) console.error(err);

  res.status(status).json({ message: err?.message || "Internal server error" });
});

async function start() {
  if (!process.env.JWT_SECRET) {
    console.warn("JWT_SECRET is not set in .env — auth endpoints will fail.");
  }

  app.listen(PORT, () => {
    console.log(`API server running on http://localhost:${PORT}`);
  });

  if (!process.env.MONGODB_URI) {
    console.warn("MONGODB_URI is not set in .env — server started without a database connection.");
    return;
  }

  let connecting = false;
  let productsSeeded = false;
  const ensureConnection = async () => {
    if (connecting) return;
    const state = mongoose.connection.readyState;
    // 1 = connected, 2 = connecting, 3 = disconnecting
    if (state === 1) {
      if (!productsSeeded) {
        try {
          await ensureDefaultProducts();
          productsSeeded = true;
        } catch (err) {
          console.error("Could not seed default products:", err.message);
        }
      }
      return;
    }
    if (state === 2 || state === 3) return;
    connecting = true;
    try {
      await connectDB();
      if (!productsSeeded) {
        await ensureDefaultProducts();
        productsSeeded = true;
      }
    } catch (err) {
      console.error("MongoDB connection failed:", err.message);
      console.warn("Retrying MongoDB connection in 15s...");
    } finally {
      connecting = false;
    }
  };

  mongoose.connection.on("connected", () =>
    console.log("MongoDB connection ready."),
  );
  mongoose.connection.on("disconnected", () =>
    console.warn("MongoDB disconnected — will retry automatically."),
  );

  // Keep retrying so the API recovers by itself after a network blip or once
  // the current IP is added to the MongoDB Atlas Network Access whitelist.
  setInterval(ensureConnection, 15000);
  await ensureConnection();
}

// On Vercel the app is served as a serverless function via `api/`;
// only open a listening port when running standalone locally.
if (process.env.VERCEL !== "1") {
  start();
}

export default app;
