/**
 * Create or promote an admin account.
 *
 * Usage:
 *   node scripts/create-admin.mjs <email> <password> [name]
 *
 * Safe to re-run: if the email already exists it is promoted to admin and its
 * password/name are updated.
 */
import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import User from "../models/User.js";

const [emailArg, passwordArg, nameArg] = process.argv.slice(2);
const email = String(emailArg || process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const password = String(passwordArg || process.env.ADMIN_PASSWORD || "");
const name = String(nameArg || "K2 Admin").trim();

if (!email || !password) {
  console.error("Usage: node scripts/create-admin.mjs <email> <password> [name]");
  process.exit(1);
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Please provide a valid email address.");
  process.exit(1);
}
if (password.length < 6) {
  console.error("Password must be at least 6 characters.");
  process.exit(1);
}

try {
  await connectDB();
  let user = await User.findOne({ email }).select("+password");
  if (!user) {
    user = new User({ name, email, password, role: "admin", isActive: true });
    console.log(`Creating new admin account for ${email}`);
  } else {
    user.name = name || user.name;
    user.role = "admin";
    user.isActive = true;
    user.password = password;
    console.log(`Promoting existing account ${email} to admin`);
  }
  await user.save();
  console.log(`Admin ready: ${email} (role: ${user.role})`);
  await mongoose.disconnect();
  process.exit(0);
} catch (err) {
  console.error("Could not create admin:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
}
