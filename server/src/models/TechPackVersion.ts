import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export type ChangedBy = "claude" | "user";

export interface ITechPackVersion extends Document {
  techPack: Types.ObjectId;
  owner: Types.ObjectId;
  versionNumber: number;
  snapshot: Record<string, unknown>;
  changeSummary: string;
  changedBy: ChangedBy;
  createdAt: Date;
  updatedAt: Date;
}

const techPackVersionSchema = new Schema<ITechPackVersion>(
  {
    techPack: {
      type: Schema.Types.ObjectId,
      ref: "TechPack",
      required: true,
      index: true,
    },
    owner: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    versionNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    snapshot: {
      type: Schema.Types.Mixed,
      required: true,
    },
    changeSummary: {
      type: String,
      required: true,
      trim: true,
    },
    changedBy: {
      type: String,
      enum: ["claude", "user"],
      required: true,
    },
  },
  { timestamps: true }
);

techPackVersionSchema.index({ techPack: 1, versionNumber: 1 }, { unique: true });

export const TechPackVersion: Model<ITechPackVersion> =
  mongoose.models.TechPackVersion ??
  mongoose.model<ITechPackVersion>("TechPackVersion", techPackVersionSchema);
