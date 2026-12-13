import { Router, type NextFunction, type Request, type Response } from "express";
import {
  getPublicTechPack,
  submitFactoryReview,
} from "../services/review.service.js";

const router = Router();

function paramString(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

router.get(
  "/techpacks/:token",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await getPublicTechPack(paramString(req.params.token));
      res.json(data);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/techpacks/:token/reviews",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await submitFactoryReview(
        paramString(req.params.token),
        req.body
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
