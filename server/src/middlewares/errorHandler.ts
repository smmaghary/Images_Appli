import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { createLogger } from "../services/logger";

const log = createLogger("http");

export class HttpError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.details = details;
  }
}

export const notFoundApi = (_req: Request, res: Response): void => {
  res.status(404).json({ error: "Route API introuvable" });
};

/** Middleware d'erreur unique, monté en dernier. */
export const errorHandler = (
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  const candidate = error as {
    status?: number;
    message?: string;
    details?: unknown;
    name?: string;
  };
  const status = typeof candidate?.status === "number" ? candidate.status : 500;
  const message = candidate?.message ?? "Erreur interne";

  if (status >= 500) {
    log.error(`${req.method} ${req.originalUrl} → ${status} : ${message}`, candidate);
  } else {
    log.warn(`${req.method} ${req.originalUrl} → ${status} : ${message}`);
  }

  if (res.headersSent) return;

  res.status(status).json({
    error: message,
    ...(candidate?.details ? { details: candidate.details } : {}),
    ...(env.isProduction ? {} : { stack: (error as Error)?.stack?.split("\n").slice(0, 6) }),
  });
};
