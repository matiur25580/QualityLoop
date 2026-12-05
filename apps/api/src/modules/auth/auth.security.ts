import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import type { AccessClaims } from "../../types/auth.js";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
export function createRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}
export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
export function createAccessToken(userId: string, sessionId: string): string {
  return jwt.sign({ typ: "access" } satisfies Pick<AccessClaims, "typ">, env.JWT_ACCESS_SECRET, {
    subject: userId, jwtid: sessionId, expiresIn: "15m", issuer: "sitesure-api", audience: "sitesure-web",
  });
}
export function verifyAccessToken(token: string): AccessClaims {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: "sitesure-api", audience: "sitesure-web" });
  if (typeof payload === "string" || payload.typ !== "access" || !payload.sub || !payload.jti) {
    throw new Error("Invalid access token");
  }
  return { sub: payload.sub, sid: payload.jti, typ: "access" };
}
