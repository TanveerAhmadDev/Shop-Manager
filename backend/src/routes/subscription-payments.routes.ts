import { Router } from "express";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/authorize.middleware.js";

import { submitSubscriptionPayment } from "../controllers/subscription-payments.controller.js";

const router = Router();

router.use(authenticate);
router.use(authorizeRoles("owner"));

router.post("/", submitSubscriptionPayment);

export default router;
