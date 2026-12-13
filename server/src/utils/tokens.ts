import crypto from "node:crypto";

export function generatePublicToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function generateMcpToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashMcpToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
