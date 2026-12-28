import type { NextFunction, Request, Response } from "express";

export const notFound = (req: Request, res: Response): void => {
  res.status(404).json({
    success: false,
    message: `${req.method} ${req.path} was not found.`,
  });
};

// Always answer with JSON, because the web and mobile apps parse every
// response as JSON.
export const errorHandler = (
  error: any,
  _req: Request,
  res: Response,
  next: NextFunction,
): void => {
  if (res.headersSent) {
    next(error);
    return;
  }

  // Unreadable request body or a body that is too large
  if (typeof error?.status === "number" && error.status < 500) {
    res.status(error.status).json({
      success: false,
      message: "The request could not be read.",
    });
    return;
  }

  // PostgreSQL: a value in the request has the wrong format, such as an ID
  if (error?.code === "22P02") {
    res.status(400).json({
      success: false,
      message: "The request contains an invalid ID or value.",
    });
    return;
  }

  console.error("Unhandled error:", error);

  res.status(500).json({
    success: false,
    message: "Something went wrong. Please try again.",
  });
};
