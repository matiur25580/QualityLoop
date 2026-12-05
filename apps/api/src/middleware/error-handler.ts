import type { ErrorRequestHandler } from "express";
import { logger } from "../lib/logger.js";
export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  const candidate = error as { code?: number; name?: string };
  if (candidate?.code === 11000) {
    res.status(409).json({ error: { code: "DUPLICATE_RESOURCE", message: "A record with the same organization-scoped identifier already exists." } });
    return;
  }
  if (candidate?.name === "ValidationError" || candidate?.name === "CastError") {
    res.status(400).json({ error: { code: "DATA_VALIDATION_FAILED", message: "The submitted data could not be validated." } });
    return;
  }
  logger.error({ err: error }, "Unhandled request error");
  res.status(500).json({ error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected error occurred." } });
};
