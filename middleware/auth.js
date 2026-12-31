import jwt from "jsonwebtoken";
import User from "../models/User.js";

export async function protect(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer ")) {
      res.status(401).json({ message: "Not authorized — please sign in" });
      return;
    }

    const token = header.slice(7).trim();
    if (!token) {
      res.status(401).json({ message: "Not authorized — please sign in" });
      return;
    }

    if (!process.env.JWT_SECRET) {
      res.status(500).json({ message: "JWT_SECRET is not configured on the server" });
      return;
    }

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      res.status(401).json({ message: "Session expired — please sign in again" });
      return;
    }

    const user = await User.findById(payload.id);
    if (!user) {
      res.status(401).json({ message: "Account no longer exists" });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({ message: "This account has been disabled" });
      return;
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/** Use after `protect` on admin-only routes. */
export function adminOnly(req, res, next) {
  if (!req.user) {
    res.status(401).json({ message: "Not authorized — please sign in" });
    return;
  }
  if (req.user.role !== "admin") {
    res.status(403).json({ message: "Admin access required" });
    return;
  }
  next();
}
