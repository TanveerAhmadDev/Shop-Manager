import { Router } from "express";

import {
  getCategories,
  createCategory,
} from "../controllers/categories.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/authorize.middleware.js";

const router = Router();

router.use(authenticate);

router.get("/", getCategories);

router.post("/", authorizeRoles("owner", "helper"), createCategory);

export default router;
