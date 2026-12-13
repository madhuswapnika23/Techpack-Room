import { Router, type NextFunction, type Request, type Response } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import {
  generateAndSaveMcpToken,
  loginUser,
  registerUser,
} from "../services/auth.service.js";
import { ServiceError } from "../services/techpack.service.js";

const router = Router();

router.post(
  "/register",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await registerUser(req.body);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/login",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await loginUser(req.body);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/mcp-token",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.userId) {
        throw new ServiceError("Unauthorized", 401);
      }
      const result = await generateAndSaveMcpToken(req.userId);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
