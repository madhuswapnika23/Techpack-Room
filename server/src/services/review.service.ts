import { z } from "zod";
import { FactoryReview, type FactoryDecision } from "../models/FactoryReview.js";
import { TechPack } from "../models/TechPack.js";
import { TechPackVersion } from "../models/TechPackVersion.js";
import { ServiceError, type TechPackSnapshot } from "./techpack.service.js";

const submitReviewSchema = z
  .object({
    decision: z.enum(["approved", "changes_requested"]),
    comment: z.string().trim().max(1000, "Comment must be at most 1000 characters").optional(),
    reviewerName: z.string().trim().min(1).max(120).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.decision === "changes_requested" &&
      (!data.comment || data.comment.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["comment"],
        message: "Comment is required when decision is changes_requested",
      });
    }
  });

export interface PublicReviewItem {
  versionNumber: number;
  decision: FactoryDecision;
  comment?: string;
  reviewerName: string;
  createdAt: Date;
}

export interface PublicTechPackResponse {
  name: string;
  styleNumber?: string;
  season?: string;
  garmentType: string;
  sizeRange: string[];
  measurements: TechPackSnapshot["measurements"];
  bom: TechPackSnapshot["bom"];
  constructionNotes: string[];
  status: string;
  currentVersion: number;
  publishedAt?: Date;
  reviews: PublicReviewItem[];
}

export async function getPublicTechPack(
  token: string
): Promise<PublicTechPackResponse> {
  const pack = await TechPack.findOne({ publicToken: token });
  if (!pack) {
    throw new ServiceError("TechPack not found", 404);
  }

  const latestVersion = await TechPackVersion.findOne({
    techPack: pack._id,
    versionNumber: pack.currentVersion,
  });

  const snapshot = latestVersion?.snapshot as Partial<TechPackSnapshot> | undefined;

  const reviews = await FactoryReview.find({
    techPack: pack._id,
    versionNumber: pack.currentVersion,
  }).sort({ createdAt: -1 });

  return {
    name: snapshot?.name ?? pack.name,
    styleNumber: snapshot?.styleNumber ?? pack.styleNumber,
    season: snapshot?.season ?? pack.season,
    garmentType: snapshot?.garmentType ?? pack.garmentType,
    sizeRange: snapshot?.sizeRange ?? pack.sizeRange,
    measurements: snapshot?.measurements ?? pack.measurements,
    bom: snapshot?.bom ?? pack.bom,
    constructionNotes: snapshot?.constructionNotes ?? pack.constructionNotes,
    status: pack.status,
    currentVersion: pack.currentVersion,
    publishedAt: pack.publishedAt,
    reviews: reviews.map((r) => ({
      versionNumber: r.versionNumber,
      decision: r.decision,
      comment: r.comment,
      reviewerName: r.reviewerName,
      createdAt: r.createdAt,
    })),
  };
}

export async function submitFactoryReview(
  token: string,
  input: unknown
): Promise<{ review: PublicReviewItem; status: string }> {
  const parsed = submitReviewSchema.safeParse(input);
  if (!parsed.success) {
    throw new ServiceError(
      parsed.error.issues.map((i) => i.message).join("; "),
      400
    );
  }

  const pack = await TechPack.findOne({ publicToken: token });
  if (!pack) {
    throw new ServiceError("TechPack not found", 404);
  }

  const { decision, comment, reviewerName } = parsed.data;

  const review = await FactoryReview.create({
    techPack: pack._id,
    versionNumber: pack.currentVersion,
    decision,
    comment,
    reviewerName: reviewerName ?? "Factory",
  });

  pack.status = decision;
  await pack.save();

  return {
    review: {
      versionNumber: review.versionNumber,
      decision: review.decision,
      comment: review.comment,
      reviewerName: review.reviewerName,
      createdAt: review.createdAt,
    },
    status: pack.status,
  };
}
