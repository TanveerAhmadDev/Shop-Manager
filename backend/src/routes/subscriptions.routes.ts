import { Router } from "express";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/authorize.middleware.js";
import { getMySubscription } from "../controllers/subscriptions.controller.js";

const router = Router();

router.use(authenticate);

// Owners and helpers can read the shop's subscription status.
router.get("/me", getMySubscription);

// Subscription management is restricted to owners.
router.use(authorizeRoles("owner"));

// Add owner-only payment and subscription management routes below.

export default router;
