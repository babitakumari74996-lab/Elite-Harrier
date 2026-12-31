import mongoose from "mongoose";

const orderItemSchema = new mongoose.Schema(
  {
    // Optional: the storefront catalog is static on the client, so orders store
    // a snapshot of the product details instead of requiring a Product document.
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    image: { type: String, trim: true },
    price: { type: Number, required: true, min: 0 },
    size: { type: String, required: true, trim: true },
    color: { type: String, required: true, trim: true },
    qty: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const shippingAddressSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    line1: { type: String, required: true, trim: true },
    line2: { type: String, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    country: { type: String, default: "India", trim: true },
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, unique: true, required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    items: {
      type: [orderItemSchema],
      validate: [(v) => v.length > 0, "Order must contain at least one item"],
    },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    couponCode: { type: String, trim: true, uppercase: true },
    shippingFee: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"],
      default: "pending",
      index: true,
    },
    paymentMethod: { type: String, enum: ["cod", "online"], default: "cod" },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"],
      default: "pending",
    },
    // Razorpay order/payment references for online payments.
    razorpayOrderId: { type: String, trim: true, index: true },
    razorpayPaymentId: { type: String, trim: true },
    shippingAddress: { type: shippingAddressSchema, required: true },
    deliveryDate: { type: Date },
    deliveryDelayNote: { type: String, trim: true, default: "" },
    deliveredAt: { type: Date },
    trackingNumber: { type: String, trim: true, default: "" },
    trackingUrl: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true },
    cancellationNote: { type: String, trim: true, default: "" },
    cancelledAt: { type: Date },
    refundId: { type: String, trim: true, default: "" },
    refundStatus: { type: String, trim: true, default: "" },
    refundScreenshot: { type: String, trim: true, default: "" },
  },
  { timestamps: true },
);

orderSchema.pre("validate", function () {
  if (!this.orderNumber) {
    const stamp = Date.now().toString(36).toUpperCase();
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    this.orderNumber = `K2-${stamp}-${rand}`;
  }
});

export default mongoose.model("Order", orderSchema);
