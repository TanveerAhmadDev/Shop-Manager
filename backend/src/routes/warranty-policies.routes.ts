import { Router } from "express";

import {
  getWarrantyPolicies,
  createWarrantyPolicy,
} from "../controllers/warranty-policies.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/authorize.middleware.js";

const router = Router();

router.use(authenticate);

router.get("/", getWarrantyPolicies);

router.post("/", authorizeRoles("owner", "helper"), createWarrantyPolicy);

export default router;
