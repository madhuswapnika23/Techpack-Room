import { type Types } from "mongoose";
import { TechPackVersion, type ITechPackVersion } from "../models/TechPackVersion.js";
import { type UpdateTechPackInput } from "../schemas/techpack.schema.js";
import {
  getTechPack,
  ServiceError,
  updateTechPack,
  type UpdateTechPackResult,
} from "./techpack.service.js";

export async function listVersions(
  ownerId: string | Types.ObjectId,
  techPackId: string
): Promise<ITechPackVersion[]> {
  await getTechPack(ownerId, techPackId);
  return TechPackVersion.find({ techPack: techPackId, owner: ownerId }).sort({
    versionNumber: -1,
  });
}

export async function revertToVersion(
  ownerId: string | Types.ObjectId,
  techPackId: string,
  versionNumber: number
): Promise<UpdateTechPackResult> {
  if (!Number.isInteger(versionNumber) || versionNumber < 1) {
    throw new ServiceError("Invalid version number", 400);
  }

  await getTechPack(ownerId, techPackId);

  const targetVersion = await TechPackVersion.findOne({
    techPack: techPackId,
    owner: ownerId,
    versionNumber,
  });

  if (!targetVersion) {
    throw new ServiceError(`Version v${versionNumber} not found`, 404);
  }

  return updateTechPack(
    ownerId,
    techPackId,
    `Reverted to v${versionNumber}`,
    targetVersion.snapshot as UpdateTechPackInput,
    "user"
  );
}
