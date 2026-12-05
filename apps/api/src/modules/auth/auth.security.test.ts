import { describe, expect, it } from "vitest";
import { createAccessToken, createRefreshToken, hashRefreshToken, hashPassword, verifyPassword, verifyAccessToken } from "./auth.security.js";
import { hasPermission } from "../organizations/permissions.js";
describe("authentication security primitives", () => {
  it("hashes and verifies passwords", async () => { const hash = await hashPassword("QualityPassphrase!2026"); expect(hash).not.toBe("QualityPassphrase!2026"); expect(await verifyPassword("QualityPassphrase!2026", hash)).toBe(true); expect(await verifyPassword("wrong", hash)).toBe(false); });
  it("creates opaque refresh tokens and one-way hashes", () => { const token = createRefreshToken(); expect(token.length).toBeGreaterThan(50); expect(hashRefreshToken(token)).toHaveLength(64); expect(hashRefreshToken(token)).not.toBe(token); });
  it("issues and verifies short-lived access claims", () => { const token = createAccessToken("507f1f77bcf86cd799439011", "507f191e810c19729de860ea"); expect(verifyAccessToken(token)).toEqual({ sub: "507f1f77bcf86cd799439011", sid: "507f191e810c19729de860ea", typ: "access" }); });
});
describe("quality role permissions", () => {
  it("limits inspectors to inspection execution and defect reporting", () => { expect(hasPermission("inspector", "inspections:submit")).toBe(true); expect(hasPermission("inspector", "members:invite")).toBe(false); expect(hasPermission("inspector", "capas:manage")).toBe(false); });
  it("grants quality managers CAPA and audit oversight", () => { expect(hasPermission("quality_manager", "capas:manage")).toBe(true); expect(hasPermission("quality_manager", "audit:read")).toBe(true); });
});
