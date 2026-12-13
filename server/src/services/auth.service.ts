import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { generateMcpToken, hashMcpToken } from "../utils/tokens.js";
import { ServiceError } from "./techpack.service.js";

const registerSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  brandName: z.string().trim().min(1, "Brand name is required").max(120),
});

const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export interface AuthResult {
  token: string;
  user: {
    id: string;
    email: string;
    brandName: string;
  };
}

function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: "7d" });
}

export async function registerUser(input: unknown): Promise<AuthResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    throw new ServiceError(
      parsed.error.issues.map((i) => i.message).join("; "),
      400
    );
  }

  const { email, password, brandName } = parsed.data;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new ServiceError("Email is already registered", 409);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    email,
    passwordHash,
    brandName,
  });

  const userId = user._id.toString();
  return {
    token: signToken(userId),
    user: {
      id: userId,
      email: user.email,
      brandName: user.brandName,
    },
  };
}

export async function loginUser(input: unknown): Promise<AuthResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    throw new ServiceError(
      parsed.error.issues.map((i) => i.message).join("; "),
      400
    );
  }

  const { email, password } = parsed.data;
  const user = await User.findOne({ email });
  if (!user) {
    throw new ServiceError("Invalid email or password", 401);
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new ServiceError("Invalid email or password", 401);
  }

  const userId = user._id.toString();
  return {
    token: signToken(userId),
    user: {
      id: userId,
      email: user.email,
      brandName: user.brandName,
    },
  };
}

export async function generateAndSaveMcpToken(
  userId: string
): Promise<{ mcpToken: string; createdAt: Date }> {
  const mcpToken = generateMcpToken();
  const mcpTokenHash = hashMcpToken(mcpToken);
  const createdAt = new Date();

  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: { mcpTokenHash, mcpTokenCreatedAt: createdAt } },
    { new: true }
  );

  if (!updated) {
    throw new ServiceError("User not found", 404);
  }

  return { mcpToken, createdAt };
}

export async function resolveMcpToken(token: string): Promise<string> {
  if (!token || !token.trim()) {
    throw new ServiceError("Invalid MCP token", 401);
  }

  const mcpTokenHash = hashMcpToken(token.trim());
  const user = await User.findOne({ mcpTokenHash }).select("_id");
  if (!user) {
    throw new ServiceError("Invalid MCP token", 401);
  }

  return user._id.toString();
}
