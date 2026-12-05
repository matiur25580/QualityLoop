import { Router } from "express";
import { z } from "zod";
import { Organization } from "./organization.model.js";
import { Membership } from "./membership.model.js";
import { User } from "../users/user.model.js";
import { AuditEvent } from "../audit/audit-event.model.js";
import { authenticate, requireOrganization, requirePermission } from "../auth/auth.middleware.js";
export const organizationRouter = Router();
organizationRouter.use(authenticate);
organizationRouter.get("/:organizationId", requireOrganization, requirePermission("organization:read"), async (req, res, next) => {
  try { const organization = await Organization.findById(req.organizationMembership!.organizationId).select("name slug status createdAt"); res.json({ organization, membership: { role: req.organizationMembership!.role } }); }
  catch (error) { next(error); }
});
organizationRouter.get("/:organizationId/members", requireOrganization, requirePermission("members:read"), async (req, res, next) => {
  try {
    const members = await Membership.find({ organizationId: req.organizationMembership!.organizationId, status: "active" }).populate("userId", "fullName email status").sort({ createdAt: 1 }).lean();
    res.json({ members: members.map((m: any) => ({ id: m._id, role: m.role, joinedAt: m.joinedAt, user: m.userId ? { id: m.userId._id, fullName: m.userId.fullName, email: m.userId.email } : null })) });
  } catch (error) { next(error); }
});
organizationRouter.post("/:organizationId/members", requireOrganization, requirePermission("members:invite"), async (req, res, next) => {
  try {
    const parsed = z.object({ email: z.string().trim().email().max(254), role: z.enum(["admin", "quality_manager", "quality_engineer", "inspector", "production_supervisor"]) }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", details: parsed.error.flatten() } }); return; }
    const user = await User.findOne({ email: parsed.data.email.toLowerCase(), status: "active" }).select("_id fullName email");
    if (!user) { res.status(404).json({ error: { code: "USER_NOT_FOUND", message: "Create the user's account before adding organization membership." } }); return; }
    const existing = await Membership.findOne({ organizationId: req.organizationMembership!.organizationId, userId: user._id });
    if (existing) { res.status(409).json({ error: { code: "MEMBERSHIP_EXISTS", message: "This user already has an organization membership." } }); return; }
    const membership = await Membership.create({ organizationId: req.organizationMembership!.organizationId, userId: user._id, role: parsed.data.role, invitedBy: req.auth!.userId });
    await AuditEvent.create({ organizationId: req.organizationMembership!.organizationId, actorUserId: req.auth!.userId, action: "organization.member.added", targetType: "membership", targetId: membership.id, metadata: { role: membership.role, invitedUserId: user.id }, ipAddress: req.ip });
    res.status(201).json({ membership: { id: membership.id, role: membership.role, user: { id: user.id, fullName: user.fullName, email: user.email } } });
  } catch (error) { next(error); }
});
organizationRouter.patch("/:organizationId/members/:membershipId/role", requireOrganization, requirePermission("members:role:update"), async (req, res, next) => {
  try {
    const parsed = z.object({ role: z.enum(["admin", "quality_manager", "quality_engineer", "inspector", "production_supervisor"]) }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", details: parsed.error.flatten() } }); return; }
    if (parsed.data.role === "admin" && req.organizationMembership!.role !== "owner") { res.status(403).json({ error: { code: "OWNER_REQUIRED", message: "Only an owner can grant the admin role." } }); return; }
    const membership = await Membership.findOne({ _id: req.params.membershipId, organizationId: req.organizationMembership!.organizationId, status: "active" });
    if (!membership || membership.role === "owner") { res.status(404).json({ error: { code: "MEMBERSHIP_NOT_FOUND", message: "Membership was not found or cannot be changed." } }); return; }
    const previousRole = membership.role; membership.role = parsed.data.role; await membership.save();
    await AuditEvent.create({ organizationId: membership.organizationId, actorUserId: req.auth!.userId, action: "organization.member.role_changed", targetType: "membership", targetId: membership.id, metadata: { previousRole, role: membership.role }, ipAddress: req.ip });
    res.json({ membership: { id: membership.id, role: membership.role } });
  } catch (error) { next(error); }
});
organizationRouter.get("/:organizationId/audit-events", requireOrganization, requirePermission("audit:read"), async (req, res, next) => {
  try { const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100); const events = await AuditEvent.find({ organizationId: req.organizationMembership!.organizationId }).sort({ createdAt: -1 }).limit(limit).lean(); res.json({ events }); }
  catch (error) { next(error); }
});
