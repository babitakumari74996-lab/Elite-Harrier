import { Router } from "express";
import {
  googleLogin,
  login,
  me,
  register,
  updateProfile,
} from "../controllers/authController.js";
import { protect } from "../middleware/auth.js";

const router = Router();

// Handle CORS preflight OPTIONS requests for all auth routes
router.options("/register", (req, res) => res.sendStatus(200));
router.options("/login", (req, res) => res.sendStatus(200));
router.options("/google", (req, res) => res.sendStatus(200));
router.options("/me", (req, res) => res.sendStatus(200));
router.options("/profile", (req, res) => res.sendStatus(200));

router.post("/register", register);
router.post("/login", login);
router.post("/google", googleLogin);
router.get("/me", protect, me);
router.put("/profile", protect, updateProfile);

export default router;
