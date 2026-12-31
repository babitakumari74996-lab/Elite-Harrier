import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(value) {
  return String(value ?? "").trim().toLowerCase();
}

export function toPublicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone || "",
    avatar: user.avatar || "",
    role: user.role,
    addresses: user.addresses || [],
    createdAt: user.createdAt,
  };
}

function signToken(user) {
  if (!process.env.JWT_SECRET) {
    const err = new Error("JWT_SECRET is not configured on the server");
    err.status = 500;
    throw err;
  }
  return jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
}

export async function register(req, res, next) {
  try {
    const name = String(req.body?.name ?? "").trim();
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password ?? "");
    const phone = String(req.body?.phone ?? "").trim();

    if (!name) return res.status(400).json({ message: "Name is required" });
    if (name.length > 80) return res.status(400).json({ message: "Name is too long" });
    if (!email) return res.status(400).json({ message: "Email is required" });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ message: "Enter a valid email address" });
    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }
    if (password.length > 128) return res.status(400).json({ message: "Password is too long" });

    const exists = await User.exists({ email });
    if (exists) {
      return res.status(409).json({ message: "An account with this email already exists" });
    }

    const user = await User.create({ name, email, password, phone: phone || undefined });
    res.status(201).json({ token: signToken(user), user: toPublicUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password ?? "");

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email }).select("+password");
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    if (!user.isActive) {
      return res.status(403).json({ message: "This account has been disabled" });
    }

    res.json({ token: signToken(user), user: toPublicUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function googleLogin(req, res, next) {
  try {
    const credential = String(req.body?.credential ?? "");
    const clientId =
      process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID;

    if (!credential) {
      return res.status(400).json({ message: "Google credential is required" });
    }
    if (!clientId) {
      return res.status(500).json({ message: "GOOGLE_CLIENT_ID is not configured on the server" });
    }

    let payload;
    try {
      const ticket = await new OAuth2Client(clientId).verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch {
      return res.status(401).json({ message: "Google sign-in failed — invalid token" });
    }

    if (!payload?.email || !payload.sub) {
      return res.status(401).json({ message: "Could not read your Google account" });
    }
    if (!payload.email_verified) {
      return res.status(401).json({ message: "Your Google email is not verified" });
    }

    const googleId = payload.sub;
    const email = payload.email.toLowerCase();
    const name = (payload.name || email.split("@")[0]).trim();
    const picture = payload.picture || "";

    let user = await User.findOne({ googleId });
    if (user) {
      if (!user.isActive) {
        return res.status(403).json({ message: "This account has been disabled" });
      }
      if (picture && user.avatar !== picture) {
        user.avatar = picture;
        await user.save();
      }
    } else {
      const byEmail = await User.findOne({ email });
      if (byEmail) {
        if (!byEmail.isActive) {
          return res.status(403).json({ message: "This account has been disabled" });
        }
        if (byEmail.googleId && byEmail.googleId !== googleId) {
          return res.status(409).json({
            message: "This email is linked to a different Google account",
          });
        }
        byEmail.googleId = googleId;
        if (picture) byEmail.avatar = picture;
        await byEmail.save();
        user = byEmail;
      } else {
        user = await User.create({
          name,
          email,
          googleId,
          ...(picture ? { avatar: picture } : {}),
        });
      }
    }

    res.json({ token: signToken(user), user: toPublicUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function me(req, res) {
  res.json({ user: toPublicUser(req.user) });
}

export async function updateProfile(req, res, next) {
  try {
    const user = req.user;

    if (req.body?.name !== undefined) {
      const name = String(req.body.name).trim();
      if (!name) return res.status(400).json({ message: "Name cannot be empty" });
      if (name.length > 80) return res.status(400).json({ message: "Name is too long" });
      user.name = name;
    }

    if (req.body?.phone !== undefined) {
      const phone = String(req.body.phone).trim();
      if (phone.length > 20) return res.status(400).json({ message: "Phone number is too long" });
      user.phone = phone;
    }

    await user.save();
    res.json({ user: toPublicUser(user) });
  } catch (err) {
    next(err);
  }
}
