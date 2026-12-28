import { Router } from "express";

import {
  getSyncDetails,
  getSyncIds,
  pullChanges,
} from "../controllers/sync.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/authorize.middleware.js";

const router = Router();

router.use(authenticate);
router.use(authorizeRoles("owner", "helper"));

// Everything that changed since the last sync
router.get("/pull", pullChanges);

// Complete sales and purchases that did not fit in one pull
router.post("/details", getSyncDetails);

// IDs that still exist, used to find deleted records
router.get("/ids", getSyncIds);

export default router;
