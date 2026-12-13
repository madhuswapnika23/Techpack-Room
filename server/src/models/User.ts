import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IUser extends Document {
  email: string;
  passwordHash: string;
  brandName: string;
  mcpTokenHash?: string;
  mcpTokenCreatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    brandName: {
      type: String,
      required: true,
      trim: true,
    },
    mcpTokenHash: {
      type: String,
      unique: true,
      sparse: true,
    },
    mcpTokenCreatedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

export const User: Model<IUser> =
  mongoose.models.User ?? mongoose.model<IUser>("User", userSchema);
