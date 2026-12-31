import express, { Router } from "express";
import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adminOnly, protect } from "../middleware/auth.js";
import {
  createProduct,
  deleteProduct,
  listAdminProducts,
  updateProduct,
  uploadProductImage,
} from "../controllers/productController.js";
import {
  deleteAdminOrder,
  getAdminOrder,
  listAdminOrders,
  updateAdminOrder,
} from "../controllers/adminOrderController.js";

const router = Router();

router.use(protect, adminOnly);

// Products + inventory
router.get("/products", listAdminProducts);
router.post("/products", createProduct);
router.patch("/products/:id", updateProduct);
router.put("/products/:id", updateProduct);
router.delete("/products/:id", deleteProduct);

// Image uploads: accept base64-encoded data in JSON body.
// Vercel serverless does not support express.raw().
router.post(
  "/uploads",
  express.json({ limit: "8mb" }),
  async (req, res, next) => {
    try {
      const { base64 } = req.body || {};
      if (!base64) {
        return res.status(400).json({ message: "Image data (base64) is required" });
      }
      if (typeof base64 !== "string") {
        return res.status(400).json({ message: "Image data (base64) is required" });
      }
      // Validate data URI mime type
      const extMap = {
        "image/jpeg": "jpg",
        "image/jpg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
        "image/gif": "gif",
        "image/avif": "avif",
      };
      const match = /^data:([^;,]+);base64,/i.exec(base64);
      const mimeType = match ? match[1].toLowerCase() : "";
      if (match && !extMap[mimeType]) {
        return res.status(400).json({
          message: "Unsupported image type. Use JPG, PNG, WEBP, GIF or AVIF.",
        });
      }
      const base64Data = match ? base64.slice(match[0].length) : base64;
      const buffer = Buffer.from(base64Data, "base64");
      if (buffer.length === 0) {
        return res.status(400).json({ message: "Image data is empty or invalid" });
      }

      const ext = extMap[mimeType] || "jpg";
      const filename = `${Date.now()}-${randomBytes(8).toString("hex")}.${ext}`;
      const uploadsDir = path.resolve(
        path.dirname(fileURLToPath(import.meta.url)),
        "..",
        "uploads",
      );

      await fs.mkdir(uploadsDir, { recursive: true });
      await fs.writeFile(path.join(uploadsDir, filename), buffer);
      res.status(201).json({ url: `/api/uploads/${filename}` });
    } catch (err) {
      next(err);
    }
  },
);

// Orders
router.get("/orders", listAdminOrders);
router.get("/orders/:id", getAdminOrder);
router.patch("/orders/:id", updateAdminOrder);
router.delete("/orders/:id", deleteAdminOrder);

export default router;
