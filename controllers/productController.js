import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Product from "../models/Product.js";
import { defaultProducts } from "../data/defaultProducts.js";

const UPLOADS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "uploads");

const IMAGE_MIME_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function slugify(value) {
  return String(value ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 90);
}

function hasOwn(obj, key) {
  return Boolean(obj) && Object.prototype.hasOwnProperty.call(obj, key) && obj[key] !== undefined;
}

function pick(raw, base, key, fallback) {
  if (hasOwn(raw, key)) return raw[key];
  if (base && base[key] !== undefined) return base[key];
  return fallback;
}

function parseList(value) {
  if (Array.isArray(value)) return value.map((item) => String(item ?? "").trim()).filter(Boolean);
  return String(value ?? "")
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeProductInput(rawBody, base = {}) {
  const raw = rawBody && typeof rawBody === "object" ? rawBody : {};

  const name = String(pick(raw, base, "name", "")).trim();
  if (!name) throw httpError(400, "Product name is required");
  if (name.length > 140) throw httpError(400, "Product name is too long (max 140 characters)");

  let slug = String(pick(raw, base, "slug", "")).trim().toLowerCase();
  if (!slug) slug = slugify(name);
  if (!slug) throw httpError(400, "Product slug is required");
  if (slug.length > 100) throw httpError(400, "Product slug is too long (max 100 characters)");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw httpError(400, "Slug can only contain lowercase letters, numbers and hyphens");
  }

  const price = Number(pick(raw, base, "price", NaN));
  if (!Number.isFinite(price) || price < 0) {
    throw httpError(400, "Price must be a valid number of 0 or more");
  }
  if (price > 100000000) throw httpError(400, "Price is too large");

  let compareAtPrice = null;
  const rawCompare = pick(raw, base, "compareAtPrice", null);
  if (rawCompare !== null && rawCompare !== undefined && String(rawCompare).trim() !== "") {
    compareAtPrice = Number(rawCompare);
    if (!Number.isFinite(compareAtPrice) || compareAtPrice < 0) {
      throw httpError(400, "Compare-at price must be a valid number");
    }
    if (compareAtPrice <= price) {
      throw httpError(400, "Compare-at price must be higher than the selling price");
    }
  }

  const category = String(pick(raw, base, "category", "")).trim();
  if (!category) throw httpError(400, "Category is required");
  if (category.length > 80) throw httpError(400, "Category is too long (max 80 characters)");

  const description = String(pick(raw, base, "description", "")).trim();
  if (description.length > 5000) {
    throw httpError(400, "Description is too long (max 5000 characters)");
  }

  const rawDetails = pick(raw, base, "details", []);
  const detailsSource = Array.isArray(rawDetails) ? rawDetails : String(rawDetails ?? "").split(/\r?\n/);
  const details = detailsSource
    .map((item) => String(item ?? "").trim())
    .filter(Boolean)
    .slice(0, 40)
    .map((item) => item.slice(0, 240));

  const rawColors = pick(raw, base, "colors", []);
  if (!Array.isArray(rawColors)) throw httpError(400, "Colours must be a list");
  const colors = rawColors
    .slice(0, 24)
    .map((color, index) => {
      const colorName = String(color?.name ?? "").trim();
      if (!colorName) throw httpError(400, `Colour ${index + 1} needs a name`);
      const hex = String(color?.hex ?? "#111111").trim().toLowerCase();
      if (!/^#[0-9a-f]{6}$/.test(hex)) {
        throw httpError(400, `Colour "${colorName}" needs a valid hex code like #111111`);
      }
      const colorImage = String(color?.image ?? "").trim().slice(0, 2000);
      const rawColorGallery = Array.isArray(color?.gallery) ? color.gallery : [];
      const colorGallery = [
        ...new Set(
          rawColorGallery
            .map((item) => String(item ?? "").trim())
            .filter(Boolean),
        ),
      ]
        .filter((item) => item !== colorImage)
        .slice(0, 12)
        .map((item) => item.slice(0, 2000));
      return {
        name: colorName.slice(0, 50),
        hex,
        image: colorImage,
        gallery: colorGallery,
      };
    });
  if (colors.length === 0) {
    throw httpError(400, "Add at least one colour option");
  }

  const rawSizes = pick(raw, base, "sizes", []);
  const sizes = [...new Set(parseList(rawSizes).map((size) => size.slice(0, 30)))].slice(0, 30);
  if (sizes.length === 0) throw httpError(400, "Add at least one size option");

  const image = String(pick(raw, base, "image", "")).trim();
  if (!image) throw httpError(400, "Main product image is required");
  if (image.length > 2000) throw httpError(400, "Image URL is too long");

  const rawGallery = pick(raw, base, "gallery", []);
  const gallerySource = Array.isArray(rawGallery) ? rawGallery : String(rawGallery ?? "").split(/\r?\n/);
  const gallery = [...new Set(gallerySource.map((item) => String(item ?? "").trim()).filter(Boolean))]
    .slice(0, 12)
    .map((item) => item.slice(0, 2000));
  if (gallery.length === 0) gallery.push(image);

  const badge = String(pick(raw, base, "badge", "") ?? "").trim().slice(0, 40);

  const stock = Number(pick(raw, base, "stock", 0));
  if (!Number.isInteger(stock) || stock < 0 || stock > 1000000) {
    throw httpError(400, "Stock must be a whole number of 0 or more");
  }

  return {
    name,
    slug,
    price,
    compareAtPrice,
    category,
    description,
    details,
    colors,
    sizes,
    image,
    gallery,
    badge,
    stock,
    isActive: Boolean(pick(raw, base, "isActive", true)),
    isFeatured: Boolean(pick(raw, base, "isFeatured", false)),
  };
}

export function toPublicProduct(doc) {
  const product = doc?.toObject ? doc.toObject() : doc;
  return {
    id: product._id.toString(),
    slug: product.slug,
    name: product.name,
    price: product.price,
    ...(product.compareAtPrice != null ? { compareAtPrice: product.compareAtPrice } : {}),
    category: product.category,
    description: product.description || "",
    details: Array.isArray(product.details) ? product.details : [],
    colors: (product.colors || []).map((color) => ({
      name: color.name,
      hex: color.hex,
      image: color.image || "",
      gallery: Array.isArray(color.gallery) ? color.gallery : [],
    })),
    sizes: Array.isArray(product.sizes) ? product.sizes : [],
    image: product.image,
    gallery:
      Array.isArray(product.gallery) && product.gallery.length > 0
        ? product.gallery
        : [product.image],
    ...(product.badge ? { badge: product.badge } : {}),
    stock: product.stock ?? 0,
    lastStock: product.lastStock ?? 0,
    isActive: product.isActive !== false,
    isFeatured: Boolean(product.isFeatured),
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

export async function ensureDefaultProducts() {
  const count = await Product.estimatedDocumentCount();
  if (count > 0) return;
  await Product.insertMany(defaultProducts);
  console.log(`Seeded ${defaultProducts.length} default products.`);
}

// ---------------------------------------------------------------------------
// Public storefront endpoints
// ---------------------------------------------------------------------------

export async function listProducts(_req, res, next) {
  try {
    const products = await Product.find({ isActive: true }).sort({ _id: 1 });
    res.json({ products: products.map(toPublicProduct) });
  } catch (err) {
    next(err);
  }
}

export async function getProductBySlug(req, res, next) {
  try {
    const slug = String(req.params.slug ?? "").trim().toLowerCase();
    const product = await Product.findOne({ slug, isActive: true });
    if (!product) {
      res.status(404).json({ message: "Product not found" });
      return;
    }
    res.json({ product: toPublicProduct(product) });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Admin product endpoints
// ---------------------------------------------------------------------------

export async function listAdminProducts(_req, res, next) {
  try {
    const products = await Product.find({}).sort({ _id: -1 });
    res.json({ products: products.map(toPublicProduct) });
  } catch (err) {
    next(err);
  }
}

export async function createProduct(req, res, next) {
  try {
    const data = normalizeProductInput(req.body);
    const exists = await Product.findOne({ slug: data.slug }).select("_id");
    if (exists) {
      res.status(409).json({ message: "A product with this slug already exists" });
      return;
    }
    const product = await Product.create({ ...data, lastStock: data.stock });
    res.status(201).json({ product: toPublicProduct(product) });
  } catch (err) {
    next(err);
  }
}

export async function updateProduct(req, res, next) {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      res.status(404).json({ message: "Product not found" });
      return;
    }
    const data = normalizeProductInput(req.body, product.toObject());
    const duplicate = await Product.findOne({
      slug: data.slug,
      _id: { $ne: product._id },
    }).select("_id");
    if (duplicate) {
      res.status(409).json({ message: "A product with this slug already exists" });
      return;
    }
    const previousStock = Number(product.stock ?? 0);
    Object.assign(product, data);
    // Remember the last positive stock level so out-of-stock items can be restored.
    if (data.stock > 0) {
      product.lastStock = data.stock;
    } else if (previousStock > 0) {
      product.lastStock = previousStock;
    }
    await product.save();
    res.json({ product: toPublicProduct(product) });
  } catch (err) {
    next(err);
  }
}

export async function deleteProduct(req, res, next) {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) {
      res.status(404).json({ message: "Product not found" });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function uploadProductImage(req, res, next) {
  try {
    const contentType = String(req.headers["content-type"] || "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    const extension = IMAGE_MIME_EXTENSIONS[contentType];
    if (!extension) {
      res.status(400).json({ message: "Unsupported image type. Use JPG, PNG, WEBP, GIF or AVIF." });
      return;
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ message: "Image file is required" });
      return;
    }

    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    const filename = `${Date.now()}-${randomBytes(8).toString("hex")}.${extension}`;
    await fs.writeFile(path.join(UPLOADS_DIR, filename), req.body);
    res.status(201).json({ url: `/api/uploads/${filename}` });
  } catch (err) {
    next(err);
  }
}
