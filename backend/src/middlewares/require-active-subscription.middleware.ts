import type { Request, Response, NextFunction } from "express";

import { getSubscriptionAccess } from "../utils/subscriptionAccess.js";

export const requireActiveSubscription = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const shopId = req.user?.shopId;

    if (!shopId) {
      res.status(401).json({
        success: false,
        message: "Shop information is missing.",
      });
      return;
    }

    const access = await getSubscriptionAccess(shopId);

    if (!access.allowed) {
      res.status(403).json({
        success: false,
        code: access.code,
        message: access.message,
      });
      return;
    }

    next();
  } catch (error) {
    console.error("Subscription middleware error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to verify your subscription.",
    });
  }
};
