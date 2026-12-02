import { Request, Response, NextFunction } from "express";
import { pool } from "../config/db.js";

// GET CURRENT SHOP INFORMATION
// GET /api/v1/shop/me
export const getMyShop = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    // Get shop ID from authenticated user.
    const shopId = req.user!.shopId;

    const result = await pool.query(
      `
        SELECT
          id,
          shop_name,
          phone,
          email,
          address,
          model_code_prefix,
          printing_enabled,
          created_at,
          updated_at
        FROM shops
        WHERE id = $1
      `,
      [shopId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Shop not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Shop information retrieved successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE CURRENT SHOP INFORMATION
// PUT /api/v1/shop/me

export const updateMyShop = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const shopId = req.user!.shopId;

    const { shop_name, phone, email, address } = req.body;

    // ----------------------------------------
    // 1. Validate request body
    // ----------------------------------------

    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body.",
      });
    }

    const allowedFields = ["shop_name", "phone", "email", "address"];

    const receivedFields = Object.keys(req.body);

    // Reject fields that are not allowed
    const invalidFields = receivedFields.filter(
      (field) => !allowedFields.includes(field),
    );

    if (invalidFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `These fields cannot be updated: ${invalidFields.join(", ")}`,
      });
    }

    // At least one field must be provided
    if (receivedFields.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide at least one field to update.",
      });
    }

    // ----------------------------------------
    // 2. Prepare update values
    // ----------------------------------------

    const updates: string[] = [];
    const values: (string | null)[] = [];

    const addUpdate = (column: string, value: string | null) => {
      values.push(value);
      updates.push(`${column} = $${values.length}`);
    };

    // ----------------------------------------
    // 3. Validate shop name
    // ----------------------------------------

    if (shop_name !== undefined) {
      if (typeof shop_name !== "string") {
        return res.status(400).json({
          success: false,
          message: "Shop name must be a string.",
        });
      }

      const cleanName = shop_name.trim();

      if (!cleanName) {
        return res.status(400).json({
          success: false,
          message: "Shop name is required.",
        });
      }

      if (cleanName.length > 150) {
        return res.status(400).json({
          success: false,
          message: "Shop name cannot exceed 150 characters.",
        });
      }

      addUpdate("shop_name", cleanName);
    }

    // ----------------------------------------
    // 4. Validate phone
    // ----------------------------------------

    if (phone !== undefined) {
      if (typeof phone !== "string") {
        return res.status(400).json({
          success: false,
          message: "Phone number must be a string.",
        });
      }

      const cleanPhone = phone.trim();

      if (
        cleanPhone.length > 20 ||
        (cleanPhone !== "" && !/^[0-9+\-()\s]+$/.test(cleanPhone))
      ) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid phone number.",
        });
      }

      addUpdate("phone", cleanPhone || null);
    }

    // ----------------------------------------
    // 5. Validate email
    // ----------------------------------------

    if (email !== undefined) {
      if (typeof email !== "string") {
        return res.status(400).json({
          success: false,
          message: "Email must be a string.",
        });
      }

      const cleanEmail = email.trim().toLowerCase();

      if (
        cleanEmail.length > 150 ||
        (cleanEmail !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail))
      ) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid email address.",
        });
      }

      addUpdate("email", cleanEmail || null);
    }

    // ----------------------------------------
    // 6. Validate address
    // ----------------------------------------

    if (address !== undefined) {
      if (typeof address !== "string") {
        return res.status(400).json({
          success: false,
          message: "Address must be a string.",
        });
      }

      addUpdate("address", address.trim() || null);
    }

    // ----------------------------------------
    // 7. Update shop in database
    // ----------------------------------------

    values.push(shopId);

    const result = await pool.query(
      `
        UPDATE shops
        SET
          ${updates.join(", ")},
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $${values.length}
        RETURNING
          id,
          shop_name,
          phone,
          email,
          address,
          model_code_prefix,
          printing_enabled,
          created_at,
          updated_at
      `,
      values,
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Shop not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Shop information updated successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};
