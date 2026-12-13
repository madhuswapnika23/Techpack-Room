import mongoose, { type ClientSession, type FilterQuery, type Types } from "mongoose";
import {
  TechPack,
  type GarmentType,
  type IBomItem,
  type IMeasurement,
  type ITechPack,
  type TechPackStatus,
} from "../models/TechPack.js";
import { TechPackVersion, type ChangedBy } from "../models/TechPackVersion.js";
import {
  createTechPackSchema,
  findInvalidMeasurementSizeKeys,
  updateTechPackSchema,
  type CreateTechPackInput,
  type UpdateTechPackInput,
} from "../schemas/techpack.schema.js";
import { generatePublicToken } from "../utils/tokens.js";

export class ServiceError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "ServiceError";
    this.statusCode = statusCode;
  }
}

export interface TechPackSnapshot {
  name: string;
  styleNumber?: string;
  season?: string;
  garmentType: GarmentType;
  sizeRange: string[];
  measurements: IMeasurement[];
  bom: IBomItem[];
  constructionNotes: string[];
}

export interface ListTechPackFilters {
  status?: TechPackStatus;
  garmentType?: GarmentType;
  search?: string;
  limit?: number;
}

export interface UpdateTechPackResult {
  changed: boolean;
  techPack: ITechPack;
}

function buildSnapshot(pack: {
  name: string;
  styleNumber?: string;
  season?: string;
  garmentType: GarmentType;
  sizeRange: string[];
  measurements: IMeasurement[];
  bom: IBomItem[];
  constructionNotes: string[];
}): TechPackSnapshot {
  return {
    name: pack.name,
    styleNumber: pack.styleNumber,
    season: pack.season,
    garmentType: pack.garmentType,
    sizeRange: [...pack.sizeRange],
    measurements: pack.measurements.map((m) => ({
      pointOfMeasure: m.pointOfMeasure,
      tolerance: m.tolerance,
      values: { ...m.values },
    })),
    bom: pack.bom.map((b) => ({
      item: b.item,
      material: b.material,
      quantity: b.quantity,
      unit: b.unit,
      supplier: b.supplier,
    })),
    constructionNotes: [...pack.constructionNotes],
  };
}

function canonicalize(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalize(item)).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalize(v)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function isTransactionUnsupportedError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return (
    message.includes("transaction numbers are only allowed on a replica set") ||
    message.includes("transactions are not supported") ||
    message.includes("replica set")
  );
}

async function runWithOptionalTransaction<T>(
  operation: (session: ClientSession | null) => Promise<T>,
  fallback: () => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result: T | undefined;
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result as T;
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      return fallback();
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function createTechPack(
  ownerId: string | Types.ObjectId,
  input: CreateTechPackInput
): Promise<ITechPack> {
  const parsed = createTechPackSchema.safeParse(input);
  if (!parsed.success) {
    throw new ServiceError(
      parsed.error.issues.map((issue) => issue.message).join("; "),
      400
    );
  }

  const data = parsed.data;
  const changedBy: ChangedBy = data.createdVia === "claude" ? "claude" : "user";

  const createInSession = async (session: ClientSession | null): Promise<ITechPack> => {
    const [created] = await TechPack.create(
      [
        {
          owner: ownerId,
          name: data.name,
          styleNumber: data.styleNumber,
          season: data.season,
          garmentType: data.garmentType,
          sizeRange: data.sizeRange,
          measurements: data.measurements,
          bom: data.bom,
          constructionNotes: data.constructionNotes,
          status: "draft",
          currentVersion: 1,
          createdVia: data.createdVia,
        },
      ],
      session ? { session } : undefined
    );

    await TechPackVersion.create(
      [
        {
          techPack: created._id,
          owner: ownerId,
          versionNumber: 1,
          snapshot: buildSnapshot(created.toObject()),
          changeSummary: "Created",
          changedBy,
        },
      ],
      session ? { session } : undefined
    );

    return created;
  };

  // Safe ordering fallback for standalone MongoDB (e.g., mongodb-memory-server):
  // create the pack first, then v1; if v1 fails, remove the pack so no pack exists without v1.
  const createWithSafeOrdering = async (): Promise<ITechPack> => {
    const created = await TechPack.create({
      owner: ownerId,
      name: data.name,
      styleNumber: data.styleNumber,
      season: data.season,
      garmentType: data.garmentType,
      sizeRange: data.sizeRange,
      measurements: data.measurements,
      bom: data.bom,
      constructionNotes: data.constructionNotes,
      status: "draft",
      currentVersion: 1,
      createdVia: data.createdVia,
    });

    try {
      await TechPackVersion.create({
        techPack: created._id,
        owner: ownerId,
        versionNumber: 1,
        snapshot: buildSnapshot(created.toObject()),
        changeSummary: "Created",
        changedBy,
      });
    } catch (error) {
      await TechPack.deleteOne({ _id: created._id });
      throw error;
    }

    return created;
  };

  return runWithOptionalTransaction(createInSession, createWithSafeOrdering);
}

export async function updateTechPack(
  ownerId: string | Types.ObjectId,
  id: string,
  changeSummary: string,
  fields: UpdateTechPackInput,
  changedBy: ChangedBy
): Promise<UpdateTechPackResult> {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ServiceError("Invalid tech pack ID", 400);
  }

  const trimmedSummary = changeSummary.trim();
  if (!trimmedSummary) {
    throw new ServiceError("changeSummary is required", 400);
  }

  const parsed = updateTechPackSchema.safeParse(fields);
  if (!parsed.success) {
    throw new ServiceError(
      parsed.error.issues.map((issue) => issue.message).join("; "),
      400
    );
  }

  const existing = await TechPack.findOne({ _id: id, owner: ownerId });
  if (!existing) {
    throw new ServiceError("TechPack not found", 404);
  }

  const existingPlain = existing.toObject();
  const updates = parsed.data;
  const nextSnapshot: TechPackSnapshot = buildSnapshot({
    name: updates.name ?? existingPlain.name,
    styleNumber:
      updates.styleNumber !== undefined ? updates.styleNumber : existingPlain.styleNumber,
    season: updates.season !== undefined ? updates.season : existingPlain.season,
    garmentType: updates.garmentType ?? existingPlain.garmentType,
    sizeRange: updates.sizeRange ?? existingPlain.sizeRange,
    measurements: updates.measurements ?? existingPlain.measurements,
    bom: updates.bom ?? existingPlain.bom,
    constructionNotes: updates.constructionNotes ?? existingPlain.constructionNotes,
  });

  const invalidKeys = findInvalidMeasurementSizeKeys(
    nextSnapshot.measurements,
    nextSnapshot.sizeRange
  );
  if (invalidKeys.length > 0) {
    throw new ServiceError(
      `Measurement size keys must exist in sizeRange. Invalid: ${invalidKeys.join(", ")}`,
      400
    );
  }

  const currentSnapshot = buildSnapshot(existingPlain);
  if (canonicalize(currentSnapshot) === canonicalize(nextSnapshot)) {
    return { changed: false, techPack: existing };
  }

  const nextVersion = existing.currentVersion + 1;
  const nextStatus: TechPackStatus =
    existing.status === "published" ? "published" : existing.status;

  const updateInSession = async (
    session: ClientSession | null
  ): Promise<UpdateTechPackResult> => {
    const updated = await TechPack.findOneAndUpdate(
      { _id: existing._id, owner: ownerId, currentVersion: existing.currentVersion },
      {
        $set: {
          ...nextSnapshot,
          status: nextStatus,
          currentVersion: nextVersion,
        },
      },
      { new: true, ...(session ? { session } : {}) }
    );

    if (!updated) {
      throw new ServiceError("TechPack update conflict", 409);
    }

    await TechPackVersion.create(
      [
        {
          techPack: updated._id,
          owner: ownerId,
          versionNumber: nextVersion,
          snapshot: nextSnapshot,
          changeSummary: trimmedSummary,
          changedBy,
        },
      ],
      session ? { session } : undefined
    );

    return { changed: true, techPack: updated };
  };

  // Safe ordering fallback for standalone MongoDB (e.g., mongodb-memory-server):
  // write the new TechPackVersion first (enforced unique on (techPack, versionNumber)),
  // then update TechPack; if the TechPack update fails, delete the created version record.
  const updateWithSafeOrdering = async (): Promise<UpdateTechPackResult> => {
    const versionDoc = await TechPackVersion.create({
      techPack: existing._id,
      owner: ownerId,
      versionNumber: nextVersion,
      snapshot: nextSnapshot,
      changeSummary: trimmedSummary,
      changedBy,
    });

    try {
      const updated = await TechPack.findOneAndUpdate(
        { _id: existing._id, owner: ownerId, currentVersion: existing.currentVersion },
        {
          $set: {
            ...nextSnapshot,
            status: nextStatus,
            currentVersion: nextVersion,
          },
        },
        { new: true }
      );

      if (!updated) {
        await TechPackVersion.deleteOne({ _id: versionDoc._id });
        throw new ServiceError("TechPack update conflict", 409);
      }

      return { changed: true, techPack: updated };
    } catch (error) {
      await TechPackVersion.deleteOne({ _id: versionDoc._id });
      throw error;
    }
  };

  return runWithOptionalTransaction(updateInSession, updateWithSafeOrdering);
}

export async function getTechPack(
  ownerId: string | Types.ObjectId,
  id: string
): Promise<ITechPack> {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ServiceError("Invalid tech pack ID", 400);
  }

  const pack = await TechPack.findOne({ _id: id, owner: ownerId });
  if (!pack) {
    throw new ServiceError("TechPack not found", 404);
  }

  return pack;
}

export async function listTechPacks(
  ownerId: string | Types.ObjectId,
  filters: ListTechPackFilters = {}
): Promise<ITechPack[]> {
  const query: FilterQuery<ITechPack> = { owner: ownerId };

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.garmentType) {
    query.garmentType = filters.garmentType;
  }

  if (filters.search && filters.search.trim()) {
    const pattern = new RegExp(filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = [{ name: pattern }, { styleNumber: pattern }, { season: pattern }];
  }

  let cursor = TechPack.find(query).sort({ updatedAt: -1 });
  if (filters.limit !== undefined && filters.limit > 0) {
    cursor = cursor.limit(Math.min(filters.limit, 100));
  }
  return cursor;
}

export async function publishTechPack(
  ownerId: string | Types.ObjectId,
  id: string
): Promise<ITechPack> {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ServiceError("Invalid tech pack ID", 400);
  }

  const pack = await TechPack.findOne({ _id: id, owner: ownerId });
  if (!pack) {
    throw new ServiceError("TechPack not found", 404);
  }

  if (!pack.publicToken) {
    pack.publicToken = generatePublicToken();
  }
  pack.status = "published";
  pack.publishedAt = new Date();
  await pack.save();

  return pack;
}
