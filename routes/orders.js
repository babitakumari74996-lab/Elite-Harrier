import { Router } from "express";
import { protect } from "../middleware/auth.js";
import {
  cancelMyOrder,
  createOrder,
  getMyOrder,
  listMyOrders,
} from "../controllers/orderController.js";
import { downloadInvoice } from "../controllers/invoiceController.js";

const router = Router();

// Every order route requires a valid session and only ever exposes the
// authenticated user's own orders.
router.use(protect);

router.get("/", listMyOrders);
router.post("/", createOrder);
router.get("/:id/invoice", downloadInvoice);
router.post("/:id/cancel", cancelMyOrder);
router.get("/:id", getMyOrder);

export default router;
