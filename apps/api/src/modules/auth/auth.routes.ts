import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import mongoose from "mongoose";
import { User } from "../users/user.model.js";
import { Organization } from "../organizations/organization.model.js";
import { Membership } from "../organizations/membership.model.js";
import { Session } from "./session.model.js";
import { AuditEvent } from "../audit/audit-event.model.js";
import { authenticate } from "./auth.middleware.js";
import { createAccessToken, createRefreshToken, hashPassword, hashRefreshToken, verifyPassword } from "./auth.security.js";
import { env } from "../../config/env.js";

export const authRouter = Router();
const registerSchema = z.object({ fullName: z.string().trim().min(2).max(120), email: z.string().trim().email().max(254), password: z.string().min(12).max(128), organizationName: z.string().trim().min(2).max(140) });
const loginSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128) });
const cookieName = "qualityloop_refresh";
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false, message: { error: { code: "LOGIN_RATE_LIMITED", message: "Too many sign-in attempts. Try again later." } } });
const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: "draft-7", legacyHeaders: false, message: { error: { code: "REGISTRATION_RATE_LIMITED", message: "Too many registration attempts. Try again later." } } });
const refreshLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false });
const cookieOptions = { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "strict" as const, path: "/api/auth", maxAge: 30 * 24 * 60 * 60 * 1000 };
function setRefreshCookie(res: Response, token: string): void { res.cookie(cookieName, token, cookieOptions); }
function clearRefreshCookie(res: Response): void { res.clearCookie(cookieName, { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "strict", path: "/api/auth" }); }
function clientMetadata(req: Request) { return { ipAddress: req.ip, userAgent: req.get("user-agent")?.slice(0, 500) }; }

authRouter.post("/register", registerLimiter, async (req, res, next) => {
  let userId: mongoose.Types.ObjectId | undefined;
  let organizationId: mongoose.Types.ObjectId | undefined;
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", details: parsed.error.flatten() } }); return; }
    const email = parsed.data.email.toLowerCase();
    if (await User.exists({ email })) { res.status(409).json({ error: { code: "EMAIL_ALREADY_REGISTERED", message: "An account with this email already exists." } }); return; }
    const user = await User.create({ fullName: parsed.data.fullName, email, passwordHash: await hashPassword(parsed.data.password) });
    userId = user._id;
    const slug = parsed.data.organizationName.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) + "-" + createRefreshToken().slice(0, 5);
    const organization = await Organization.create({ name: parsed.data.organizationName, slug, createdBy: user._id });
    organizationId = organization._id;
    await Membership.create({ organizationId: organization._id, userId: user._id, role: "owner" });
    const refreshToken = createRefreshToken();
    const session = await Session.create({ userId: user._id, refreshTokenHash: hashRefreshToken(refreshToken), expiresAt: new Date(Date.now() + cookieOptions.maxAge), ...clientMetadata(req) });
    await AuditEvent.create({ organizationId: organization._id, actorUserId: user._id, action: "auth.register", targetType: "user", targetId: user.id, ipAddress: req.ip });
    setRefreshCookie(res, refreshToken);
    res.status(201).json({ accessToken: createAccessToken(user.id, session.id), user: { id: user.id, fullName: user.fullName, email: user.email }, organizations: [{ id: organization.id, name: organization.name, slug: organization.slug, role: "owner" }] });
  } catch (error) {
    if (organizationId) { await Membership.deleteMany({ organizationId }).catch(() => undefined); await Organization.deleteOne({ _id: organizationId }).catch(() => undefined); }
    if (userId) { await Session.deleteMany({ userId }).catch(() => undefined); await User.deleteOne({ _id: userId }).catch(() => undefined); }
    next(error);
  }
});

authRouter.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", details: parsed.error.flatten() } }); return; }
    const user = await User.findOne({ email: parsed.data.email.toLowerCase(), status: "active" }).select("+passwordHash");
    if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
      res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." } }); return;
    }
    const memberships = await Membership.find({ userId: user._id, status: "active" }).populate("organizationId", "name slug status");
    const organizations = memberships.filter((m: any) => m.organizationId?.status === "active").map((m: any) => ({ id: m.organizationId.id, name: m.organizationId.name, slug: m.organizationId.slug, role: m.role }));
    const refreshToken = createRefreshToken();
    const session = await Session.create({ userId: user._id, refreshTokenHash: hashRefreshToken(refreshToken), expiresAt: new Date(Date.now() + cookieOptions.maxAge), ...clientMetadata(req) });
    user.lastLoginAt = new Date(); await user.save();
    await AuditEvent.create({ actorUserId: user._id, action: "auth.login", targetType: "user", targetId: user.id, ipAddress: req.ip });
    setRefreshCookie(res, refreshToken);
    res.json({ accessToken: createAccessToken(user.id, session.id), user: { id: user.id, fullName: user.fullName, email: user.email }, organizations });
  } catch (error) { next(error); }
});

authRouter.post("/refresh", refreshLimiter, async (req, res, next) => {
  try {
    const token = req.cookies?.[cookieName];
    if (typeof token !== "string" || token.length < 40) { clearRefreshCookie(res); res.status(401).json({ error: { code: "REFRESH_TOKEN_REQUIRED", message: "A refresh session is required." } }); return; }
    const oldSession = await Session.findOne({ refreshTokenHash: hashRefreshToken(token), revokedAt: null, expiresAt: { $gt: new Date() } }).select("+refreshTokenHash");
    if (!oldSession) { clearRefreshCookie(res); res.status(401).json({ error: { code: "REFRESH_SESSION_INVALID", message: "The refresh session is invalid or expired." } }); return; }
    const nextToken = createRefreshToken();
    const nextSessionId = new mongoose.Types.ObjectId();
    const revoked = await Session.findOneAndUpdate({ _id: oldSession._id, revokedAt: null, expiresAt: { $gt: new Date() } }, { $set: { revokedAt: new Date(), replacedBySessionId: nextSessionId } }, { new: true });
    if (!revoked) { clearRefreshCookie(res); res.status(401).json({ error: { code: "REFRESH_TOKEN_REUSED", message: "This refresh token has already been rotated." } }); return; }
    const newSession = await Session.create({ _id: nextSessionId, userId: oldSession.userId, refreshTokenHash: hashRefreshToken(nextToken), expiresAt: new Date(Date.now() + cookieOptions.maxAge), ...clientMetadata(req) });
    setRefreshCookie(res, nextToken);
    res.json({ accessToken: createAccessToken(oldSession.userId.toString(), newSession.id) });
  } catch (error) { next(error); }
});

authRouter.post("/logout", authenticate, async (req, res, next) => {
  try {
    await Session.updateOne({ _id: req.auth!.sessionId, userId: req.auth!.userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
    clearRefreshCookie(res);
    res.status(204).send();
  } catch (error) { next(error); }
});

authRouter.get("/me", authenticate, async (req, res, next) => {
  try {
    const user = await User.findById(req.auth!.userId).select("fullName email status createdAt");
    if (!user) { res.status(404).json({ error: { code: "USER_NOT_FOUND" } }); return; }
    const memberships = await Membership.find({ userId: user._id, status: "active" }).populate("organizationId", "name slug status");
    const organizations = memberships.filter((m: any) => m.organizationId?.status === "active").map((m: any) => ({ id: m.organizationId.id, name: m.organizationId.name, slug: m.organizationId.slug, role: m.role }));
    res.json({ user, organizations });
  } catch (error) { next(error); }
});
