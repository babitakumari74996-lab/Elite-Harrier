import { Router } from "express";
import { protect } from "../middleware/auth.js";
import { getCart, saveCart } from "../controllers/cartController.js";

const router = Router();

// Cart is stored per account on the server; only the authenticated owner can
// read or modify it.
router.use(protect);

router.get("/", getCart);
router.put("/", saveCart);

export default router;
