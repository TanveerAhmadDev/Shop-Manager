import { Router } from "express";

import { getMyShop, updateMyShop } from "../controllers/shop.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/authorize.middleware.js";

const router = Router();

// All shop routes require authentication
router.use(authenticate);

// Get shop information
router.get("/me", getMyShop);

// Only shop owner can update shop information
router.put("/me", authorizeRoles("owner"), updateMyShop);

export default router;
