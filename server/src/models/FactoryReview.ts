import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export type FactoryDecision = "approved" | "changes_requested" | "comment";

export interface IFactoryReview extends Document {
  techPack: Types.ObjectId;
  versionNumber: number;
  decision: FactoryDecision;
  comment?: string;
  reviewerName: string;
  createdAt: Date;
  updatedAt: Date;
}

const factoryReviewSchema = new Schema<IFactoryReview>(
  {
    techPack: {
      type: Schema.Types.ObjectId,
      ref: "TechPack",
      required: true,
      index: true,
    },
    versionNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    decision: {
      type: String,
      enum: ["approved", "changes_requested", "comment"],
      required: true,
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    reviewerName: {
      type: String,
      trim: true,
      default: "Factory",
    },
  },
  { timestamps: true }
);

export const FactoryReview: Model<IFactoryReview> =
  mongoose.models.FactoryReview ??
  mongoose.model<IFactoryReview>("FactoryReview", factoryReviewSchema);
