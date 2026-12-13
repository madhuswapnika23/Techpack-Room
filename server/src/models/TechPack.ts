import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export type GarmentType = "top" | "bottom" | "dress" | "outerwear" | "other";
export type TechPackStatus = "draft" | "published" | "changes_requested" | "approved";
export type CreatedVia = "claude" | "app";

export interface IMeasurement {
  pointOfMeasure: string;
  tolerance: string;
  values: Record<string, number>;
}

export interface IBomItem {
  item: string;
  material: string;
  quantity: number;
  unit: string;
  supplier: string;
}

export interface ITechPack extends Document {
  owner: Types.ObjectId;
  name: string;
  styleNumber?: string;
  season?: string;
  garmentType: GarmentType;
  sizeRange: string[];
  measurements: IMeasurement[];
  bom: IBomItem[];
  constructionNotes: string[];
  status: TechPackStatus;
  currentVersion: number;
  publicToken?: string;
  publishedAt?: Date;
  createdVia: CreatedVia;
  createdAt: Date;
  updatedAt: Date;
}

const measurementSchema = new Schema<IMeasurement>(
  {
    pointOfMeasure: { type: String, required: true, trim: true },
    tolerance: { type: String, required: true, trim: true },
    values: { type: Schema.Types.Mixed, required: true, default: {} },
  },
  { _id: false }
);

const bomItemSchema = new Schema<IBomItem>(
  {
    item: { type: String, required: true, trim: true },
    material: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true },
    unit: { type: String, required: true, trim: true },
    supplier: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const techPackSchema = new Schema<ITechPack>(
  {
    owner: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 120,
    },
    styleNumber: {
      type: String,
      trim: true,
    },
    season: {
      type: String,
      trim: true,
    },
    garmentType: {
      type: String,
      enum: ["top", "bottom", "dress", "outerwear", "other"],
      required: true,
    },
    sizeRange: {
      type: [String],
      required: true,
      validate: {
        validator: (arr: string[]) => Array.isArray(arr) && arr.length >= 1,
        message: "sizeRange must contain at least one size",
      },
    },
    measurements: {
      type: [measurementSchema],
      default: [],
    },
    bom: {
      type: [bomItemSchema],
      default: [],
    },
    constructionNotes: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ["draft", "published", "changes_requested", "approved"],
      default: "draft",
    },
    currentVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
    publicToken: {
      type: String,
      unique: true,
      sparse: true,
    },
    publishedAt: {
      type: Date,
    },
    createdVia: {
      type: String,
      enum: ["claude", "app"],
      default: "app",
    },
  },
  { timestamps: true }
);

export const TechPack: Model<ITechPack> =
  mongoose.models.TechPack ?? mongoose.model<ITechPack>("TechPack", techPackSchema);
