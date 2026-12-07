import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { Session } from "./session.model.js";
import { User } from "../users/user.model.js";
import { verifyAccessToken } from "./auth.security.js";
import { Membership } from "../organizations/membership.model.js";
import { Organization } from "../organizations/organization.model.js";
import { hasPermission, type Permission } from "../organizations/permissions.js";

export function extractBearerToken(header?: string): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(header?.trim() ?? "");
  return match?.[1] ?? null;
}

export const authenticate: RequestHandler = async (req, res, next) => {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({ error: { code: "AUTHENTICATION_REQUIRED", message: "A valid access token is required." } });
      return;
    }
    const claims = verifyAccessToken(token);
    if (!mongoose.isValidObjectId(claims.sub) || !mongoose.isValidObjectId(claims.sid)) throw new Error("Invalid token subject");
    const [session, user] = await Promise.all([
      Session.findOne({ _id: claims.sid, userId: claims.sub, revokedAt: null, expiresAt: { $gt: new Date() } }),
      User.findOne({ _id: claims.sub, status: "active" }).select("_id"),
    ]);
    if (!session || !user) {
      res.status(401).json({ error: { code: "SESSION_INVALID", message: "The session is no longer active." } });
      return;
    }
    req.auth = { userId: user._id, sessionId: session._id };
    next();
  } catch {
    res.status(401).json({ error: { code: "INVALID_ACCESS_TOKEN", message: "Authentication could not be verified." } });
  }
};

export const requireOrganization: RequestHandler = async (req, res, next) => {
  try {
    if (!req.auth) { res.status(401).json({ error: { code: "AUTHENTICATION_REQUIRED", message: "Sign in is required." } }); return; }
    const organizationId = req.params.organizationId;
    if (!mongoose.isValidObjectId(organizationId)) { res.status(400).json({ error: { code: "INVALID_ORGANIZATION_ID", message: "Organization ID is invalid." } }); return; }
    const [organization, membership] = await Promise.all([
      Organization.findOne({ _id: organizationId, status: "active" }).select("_id"),
      Membership.findOne({ organizationId, userId: req.auth.userId, status: "active" }),
    ]);
    if (!organization || !membership) {
      res.status(404).json({ error: { code: "ORGANIZATION_NOT_FOUND", message: "Organization was not found." } });
      return;
    }
    req.organizationMembership = { organizationId: organization._id, userId: req.auth.userId, role: membership.role };
    next();
  } catch (error) { next(error); }
};

export function requirePermission(permission: Permission): RequestHandler {
  return (req, res, next) => {
    const membership = req.organizationMembership;
    if (!membership) { res.status(403).json({ error: { code: "ORGANIZATION_CONTEXT_REQUIRED", message: "Organization context is required." } }); return; }
    if (!hasPermission(membership.role, permission)) {
      res.status(403).json({ error: { code: "PERMISSION_DENIED", message: "Your organization role cannot perform this action." } });
      return;
    }
    next();
  };
}
