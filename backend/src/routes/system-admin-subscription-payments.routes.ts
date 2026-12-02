import { Router } from "express";

import { authenticateSystemAdmin } from "../middlewares/system-admin.middleware.js";

import {
  confirmSubscriptionPayment,
  getPendingSubscriptionPayments,
  rejectSubscriptionPayment,
} from "../controllers/system-admin-subscription-payments.controller.js";

const router = Router();

router.use(authenticateSystemAdmin);

router.get("/pending", getPendingSubscriptionPayments);
router.patch("/:paymentId/confirm", confirmSubscriptionPayment);
router.patch("/:paymentId/reject", rejectSubscriptionPayment);

export default router;
