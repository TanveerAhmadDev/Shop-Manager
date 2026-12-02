import { Request, Response } from "express";
import { pool } from "../config/db.js";

// Get all warranty policies for the authenticated shop
export const getWarrantyPolicies = async (req: Request, res: Response) => {
  try {
    const shopId = req.user?.shopId;

    if (!shopId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized.",
      });
    }

    const result = await pool.query(
      `
      SELECT *
      FROM warranty_policies
      WHERE shop_id = $1
      ORDER BY created_at DESC
      `,
      [shopId],
    );

    return res.status(200).json({
      success: true,
      message: "Warranty policies retrieved successfully.",
      data: result.rows,
    });
  } catch (error) {
    console.error("Get warranty policies error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve warranty policies.",
    });
  }
};

// Create a new warranty policy
export const createWarrantyPolicy = async (req: Request, res: Response) => {
  const shopId = req.user?.shopId;

  const {
    id,
    name,
    duration_value,
    duration_unit,
    coverage,
    exclusions,
    terms,
  } = req.body;

  if (!shopId) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized.",
    });
  }

  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({
      success: false,
      message: "Warranty policy name is required.",
    });
  }

  const validUnits = ["days", "months", "years"];

  if (
    (duration_value === null) !== (duration_unit === null) ||
    (duration_value !== null &&
      (!Number.isInteger(duration_value) ||
        duration_value <= 0 ||
        !validUnits.includes(duration_unit)))
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid warranty duration.",
    });
  }

  for (const [field, value] of Object.entries({
    coverage,
    exclusions,
    terms,
  })) {
    if (value !== undefined && value !== null && typeof value !== "string") {
      return res.status(400).json({
        success: false,
        message: `${field} must be valid text.`,
      });
    }
  }

  if (
    id !== undefined &&
    (typeof id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      ))
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid warranty policy ID.",
    });
  }

  try {
    const result = await pool.query(
      `
      INSERT INTO warranty_policies (
        id,
        shop_id,
        name,
        duration_value,
        duration_unit,
        coverage,
        exclusions,
        terms
      )
      VALUES (
        COALESCE($1::uuid, gen_random_uuid()),
        $2, $3, $4, $5, $6, $7, $8
      )
      ON CONFLICT (id)
      DO UPDATE SET
        name = EXCLUDED.name,
        duration_value = EXCLUDED.duration_value,
        duration_unit = EXCLUDED.duration_unit,
        coverage = EXCLUDED.coverage,
        exclusions = EXCLUDED.exclusions,
        terms = EXCLUDED.terms,
        updated_at = CURRENT_TIMESTAMP
      WHERE warranty_policies.shop_id = EXCLUDED.shop_id
      RETURNING *;
      `,
      [
        id || null,
        shopId,
        name.trim(),
        duration_value ?? null,
        duration_unit ?? null,
        coverage?.trim() || null,
        exclusions?.trim() || null,
        terms?.trim() || null,
      ],
    );

    if (result.rows.length === 0) {
      return res.status(409).json({
        success: false,
        message: "This warranty policy ID belongs to another shop.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Warranty policy saved successfully.",
      data: result.rows[0],
    });
  } catch (error: any) {
    console.error("Create warranty policy error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save warranty policy.",
    });
  }
};
