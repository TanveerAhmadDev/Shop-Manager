import { Request, Response } from "express";
import { pool } from "../config/db.js";

export const getCategories = async (req: Request, res: Response) => {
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
      SELECT id, name, description, created_at, updated_at
      FROM categories
      WHERE shop_id = $1
      ORDER BY name ASC
      `,
      [shopId],
    );

    return res.status(200).json({
      success: true,
      message: "Categories retrieved successfully.",
      data: result.rows,
    });
  } catch (error) {
    console.error("Get categories error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve categories.",
    });
  }
};

export const createCategory = async (req: Request, res: Response) => {
  const shopId = req.user?.shopId;

  const { id, name, description } = req.body;

  if (!shopId) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized.",
    });
  }

  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({
      success: false,
      message: "Category name is required.",
    });
  }

  if (
    description !== undefined &&
    description !== null &&
    typeof description !== "string"
  ) {
    return res.status(400).json({
      success: false,
      message: "Category description must be valid text.",
    });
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
      message: "Invalid category ID.",
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO categories (
        id,
        shop_id,
        name,
        description
      )
      VALUES (
        COALESCE($1::uuid, gen_random_uuid()),
        $2,
        $3,
        $4
      )
      ON CONFLICT (id)
      DO UPDATE SET
        name = EXCLUDED.name,
        description = EXCLUDED.description,
        updated_at = CURRENT_TIMESTAMP
      WHERE categories.shop_id = EXCLUDED.shop_id
      RETURNING *;`,
      [id || null, shopId, name.trim(), description?.trim() || null],
    );

    if (result.rows.length === 0) {
      return res.status(409).json({
        success: false,
        message: "This category ID belongs to another shop.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Category synchronized successfully.",
      data: result.rows[0],
    });
  } catch (error: any) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "A category with this name already exists.",
      });
    }

    console.error("Create category error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to synchronize category.",
    });
  }
};
