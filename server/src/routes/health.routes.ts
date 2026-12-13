import { Router, type Request, type Response } from "express";
import { getDbStatus } from "../config/db.js";

const router = Router();

router.get("/health", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    db: getDbStatus(),
  });
});

export default router;
