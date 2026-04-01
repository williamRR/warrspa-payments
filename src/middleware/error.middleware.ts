import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { logger } from "../utils/logger";

/**
 * Middleware de manejo de errores global.
 */
export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // Log del error
  logger.error({
    type: "error",
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
  });

  // Zod validation errors
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Validation error",
      details: err.errors.map((e) => ({
        path: e.path.join("."),
        message: e.message,
      })),
    });
    return;
  }

  // Error de circuit breaker
  if (err.message?.includes("Circuit breaker is OPEN")) {
    res.status(503).json({
      error: "Service unavailable",
      message: "Flow API is temporarily unavailable. Please try again later.",
    });
    return;
  }

  // Error genérico
  res.status(500).json({
    error: "Internal server error",
    message:
      process.env.NODE_ENV === "development"
        ? err.message
        : "Something went wrong",
  });
}

/**
 * Middleware para rutas no encontradas.
 */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: "Not found",
    path: req.path,
  });
}
