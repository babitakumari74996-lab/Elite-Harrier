import app from "../server.js";
import { connectDB } from "../config/db.js";
import mongoose from "mongoose";
import fs from "node:fs/promises";
import path from "node:path";

const DIST_DIR = path.resolve(process.cwd(), "dist");

let connectionPromise = null;

// Ensure MongoDB is connected before the Express app handles an API request.
// On serverless, a cold start would otherwise hit the 503 "Database is not
// connected" middleware while mongoose is still connecting.
function ensureDatabase() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!connectionPromise) {
    connectionPromise = connectDB().finally(() => {
      connectionPromise = null;
    });
  }
  return connectionPromise;
}

export default async function handler(req, res) {
  // CORS preflight — let Express's cors middleware answer it so the
  // Access-Control-Allow-Origin header is always included.
  if (req.method === "OPTIONS") {
    app(req, res);
    return;
  }

  // API routes → Express app (login, orders, products, etc.)
  if (req.url?.startsWith("/api/")) {
    try {
      await ensureDatabase();
    } catch (err) {
      console.error("MongoDB connection failed:", err.message);
      // Let the Express /api middleware return a clean 503 JSON response.
    }
    app(req, res);
    return;
  }

  // SPA fallback → serve index.html so client-side routing works
  try {
    const html = await fs.readFile(path.join(DIST_DIR, "index.html"), "utf-8");
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(html);
  } catch {
    res.writeHead(500, { "Content-Type": "text/plain" });
    res.end("Internal server error");
  }
}
