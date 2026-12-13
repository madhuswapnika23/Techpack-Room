import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/requireAuth.js";
import { updateTechPackSchema } from "../schemas/techpack.schema.js";
import {
  createTechPack,
  getTechPack,
  listTechPacks,
  publishTechPack,
  ServiceError,
  updateTechPack,
} from "../services/techpack.service.js";
import { listVersions, revertToVersion } from "../services/version.service.js";

const router = Router();

const listQuerySchema = z.object({
  status: z
    .enum(["draft", "published", "changes_requested", "approved"])
    .optional(),
  search: z.string().trim().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});

const patchBodySchema = z.object({
  changeSummary: z.string().trim().min(1, "changeSummary is required"),
  fields: updateTechPackSchema,
});

function getOwnerId(req: Request): string {
  if (!req.userId) {
    throw new ServiceError("Unauthorized", 401);
  }
  return req.userId;
}

function paramString(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

router.use(requireAuth);

router.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new ServiceError(
        parsed.error.issues.map((i) => i.message).join("; "),
        400
      );
    }

    const packs = await listTechPacks(getOwnerId(req), parsed.data);
    res.json({ techPacks: packs });
  } catch (error) {
    next(error);
  }
});

router.post("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const pack = await createTechPack(getOwnerId(req), req.body);
    res.status(201).json({ techPack: pack });
  } catch (error) {
    next(error);
  }
});

router.get("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const pack = await getTechPack(getOwnerId(req), paramString(req.params.id));
    res.json({ techPack: pack });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = patchBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ServiceError(
        parsed.error.issues.map((i) => i.message).join("; "),
        400
      );
    }

    const result = await updateTechPack(
      getOwnerId(req),
      paramString(req.params.id),
      parsed.data.changeSummary,
      parsed.data.fields,
      "user"
    );
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.get(
  "/:id/versions",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const versions = await listVersions(
        getOwnerId(req),
        paramString(req.params.id)
      );
      res.json({ versions });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/:id/revert/:versionNumber",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const versionNumber = Number(paramString(req.params.versionNumber));
      const result = await revertToVersion(
        getOwnerId(req),
        paramString(req.params.id),
        versionNumber
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/:id/publish",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const pack = await publishTechPack(
        getOwnerId(req),
        paramString(req.params.id)
      );
      res.json({ techPack: pack });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
