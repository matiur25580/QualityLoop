import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { authenticate, requireOrganization, requirePermission } from "../auth/auth.middleware.js";
import { AuditEvent } from "../audit/audit-event.model.js";
import { Supplier } from "../quality/quality.models.js";
import { SupplierAudit } from "./supplier-audit.model.js";
import { canTransitionSupplierAudit, validateAuditResults, type SupplierAuditStatus } from "./supplier-audit.logic.js";

export const supplierAuditRouter = Router();
supplierAuditRouter.use(authenticate);
supplierAuditRouter.use("/:organizationId", requireOrganization);
const objectId = z.string().refine(mongoose.isValidObjectId);
const createSchema = z.object({
  supplierId: objectId, reference: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_-]+$/),
  title: z.string().trim().min(3).max(180), scope: z.string().trim().min(10).max(3000),
  auditType: z.enum(["initial_qualification", "periodic", "process", "remote"]),
  scheduledAt: z.string().datetime(),
  criteria: z.array(z.object({ key: z.string().trim().min(2).max(48).regex(/^[a-zA-Z0-9_-]+$/).transform(v => v.toLowerCase()), label: z.string().trim().min(2).max(180), guidance: z.string().trim().max(1000).optional() })).min(1).max(40),
}).superRefine((value, ctx) => {
  if (new Set(value.criteria.map(item => item.key)).size !== value.criteria.length) ctx.addIssue({ code: "custom", message: "Criterion keys must be unique.", path: ["criteria"] });
});
const transitionSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("scheduled") }),
  z.object({ status: z.literal("in_progress") }),
  z.object({ status: z.literal("submitted"), results: z.array(z.object({ key: z.string().trim().min(1).max(48), outcome: z.enum(["pass", "fail", "not_applicable"]), notes: z.string().trim().max(2000).optional(), severity: z.enum(["critical", "major", "minor"]).optional(), evidence: z.string().trim().max(500).optional() })).max(40) }),
  z.object({ status: z.literal("accepted"), decision: z.literal("accepted"), notes: z.string().trim().min(3).max(2000) }),
  z.object({ status: z.literal("in_progress"), decision: z.literal("rework"), notes: z.string().trim().min(3).max(2000) }),
  z.object({ status: z.literal("closed") }),
]);
supplierAuditRouter.get("/:organizationId/supplier-audits", requirePermission("suppliers:read"), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1), limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const filter: Record<string, unknown> = { organizationId: req.organizationMembership!.organizationId };
    if (typeof req.query.status === "string" && ["draft","scheduled","in_progress","submitted","accepted","closed"].includes(req.query.status)) filter.status = req.query.status;
    if (typeof req.query.supplierId === "string" && mongoose.isValidObjectId(req.query.supplierId)) filter.supplierId = req.query.supplierId;
    const [items, total] = await Promise.all([SupplierAudit.find(filter).sort({ scheduledAt: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate("supplierId", "code name status").populate("leadAuditorId", "fullName email").populate("review.reviewedBy", "fullName email").lean(), SupplierAudit.countDocuments(filter)]);
    res.json({ items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});
supplierAuditRouter.post("/:organizationId/supplier-audits", requirePermission("suppliers:manage"), async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; }
    const organizationId = req.organizationMembership!.organizationId;
    const supplier = await Supplier.findOne({ _id: parsed.data.supplierId, organizationId, status: { $ne: "suspended" } }).select("_id").lean();
    if (!supplier) { res.status(404).json({ error: { code: "SUPPLIER_NOT_FOUND", message: "Supplier was not found in this organization." } }); return; }
    const item = await SupplierAudit.create({ ...parsed.data, organizationId, scheduledAt: new Date(parsed.data.scheduledAt), leadAuditorId: req.auth!.userId });
    await AuditEvent.create({ organizationId, actorUserId: req.auth!.userId, action: "quality.supplier_audit.created", targetType: "supplier_audit", targetId: item.id, metadata: { reference: item.reference, supplierId: String(supplier._id), auditType: item.auditType }, ipAddress: req.ip });
    res.status(201).json({ item });
  } catch (error) { next(error); }
});
supplierAuditRouter.get("/:organizationId/supplier-audits/:auditId", requirePermission("suppliers:read"), async (req, res, next) => {
  try {
    const item = await SupplierAudit.findOne({ _id: req.params.auditId, organizationId: req.organizationMembership!.organizationId }).populate("supplierId", "code name status").populate("leadAuditorId", "fullName email").populate("review.reviewedBy", "fullName email").lean();
    if (!item) { res.status(404).json({ error: { code: "SUPPLIER_AUDIT_NOT_FOUND", message: "Supplier audit was not found." } }); return; }
    res.json({ item });
  } catch (error) { next(error); }
});
supplierAuditRouter.patch("/:organizationId/supplier-audits/:auditId/status", requirePermission("suppliers:manage"), async (req, res, next) => {
  try {
    const parsed = transitionSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; }
    const organizationId = req.organizationMembership!.organizationId;
    const item = await SupplierAudit.findOne({ _id: req.params.auditId, organizationId });
    if (!item) { res.status(404).json({ error: { code: "SUPPLIER_AUDIT_NOT_FOUND", message: "Supplier audit was not found." } }); return; }
    const nextStatus = parsed.data.status as SupplierAuditStatus;
    if (!canTransitionSupplierAudit(item.status as SupplierAuditStatus, nextStatus)) { res.status(409).json({ error: { code: "INVALID_STATUS_TRANSITION", message: "This supplier audit transition is not allowed." } }); return; }
    if (parsed.data.status === "submitted") {
      if (!validateAuditResults(item.criteria, parsed.data.results)) { res.status(400).json({ error: { code: "AUDIT_RESULTS_INCOMPLETE", message: "Provide exactly one result per criterion; every failed criterion needs notes and severity." } }); return; }
      item.results = parsed.data.results;
      item.findings = parsed.data.results.filter(result => result.outcome === "fail");
      item.submittedAt = new Date();
    }
    if (parsed.data.status === "accepted" || ("decision" in parsed.data && parsed.data.decision === "rework")) {
      if (!("decision" in parsed.data) || !parsed.data.notes?.trim()) { res.status(400).json({ error: { code: "AUDIT_REVIEW_REQUIRED", message: "A review decision and rationale are required." } }); return; }
      item.review = { decision: parsed.data.decision, notes: parsed.data.notes, reviewedBy: req.auth!.userId, reviewedAt: new Date() };
    }
    if (parsed.data.status === "closed" && item.findings.some(finding => finding.severity === "critical" || finding.severity === "major")) {
      res.status(409).json({ error: { code: "OPEN_MAJOR_FINDINGS", message: "Critical or major findings must be addressed through supplier corrective actions before audit closure." } }); return;
    }
    item.status = nextStatus;
    if (nextStatus === "closed") item.closedAt = new Date();
    await item.save();
    await AuditEvent.create({ organizationId, actorUserId: req.auth!.userId, action: "quality.supplier_audit.status_changed", targetType: "supplier_audit", targetId: item.id, metadata: { status: item.status, findings: item.findings.length, decision: item.review?.decision }, ipAddress: req.ip });
    res.json({ item });
  } catch (error) { next(error); }
});
