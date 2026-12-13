import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { ServiceError } from "../services/techpack.service.js";

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

interface JwtPayload {
  sub?: string;
}

export function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    next(new ServiceError("Authorization Bearer token is required", 401));
    return;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    next(new ServiceError("Authorization Bearer token is required", 401));
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    if (!decoded.sub) {
      next(new ServiceError("Invalid token payload", 401));
      return;
    }
    req.userId = decoded.sub;
    next();
  } catch {
    next(new ServiceError("Invalid or expired token", 401));
  }
}
