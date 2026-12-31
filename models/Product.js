import mongoose from "mongoose";

const colorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    hex: { type: String, required: true, trim: true },
    image: { type: String, default: "", trim: true },
    gallery: [{ type: String, trim: true }],
  },
  { _id: false },
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, "Product name is required"], trim: true },
    slug: {
      type: String,
      required: [true, "Slug is required"],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    price: { type: Number, required: [true, "Price is required"], min: 0 },
    compareAtPrice: { type: Number, min: 0 },
    category: { type: String, required: [true, "Category is required"], trim: true, index: true },
    description: { type: String, default: "", trim: true },
    details: [{ type: String, trim: true }],
    colors: [colorSchema],
    sizes: [{ type: String, trim: true }],
    image: { type: String, required: [true, "Main image is required"], trim: true },
    gallery: [{ type: String, trim: true }],
    badge: { type: String, trim: true },
    stock: { type: Number, default: 0, min: 0 },
    /** Last positive stock count, so "Back in stock" can restore the previous level. */
    lastStock: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true, index: true },
    isFeatured: { type: Boolean, default: false },
  },
  { timestamps: true },
);

productSchema.index({ name: "text", description: "text", category: "text" });

export default mongoose.model("Product", productSchema);
