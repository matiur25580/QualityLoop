import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { authenticate, requireOrganization, requirePermission } from "../auth/auth.middleware.js";
import { AuditEvent } from "../audit/audit-event.model.js";
import { Supplier, NonConformance } from "../quality/quality.models.js";
import { SupplierCorrectiveAction } from "./supplier-corrective-action.model.js";
import { canTransitionSupplierCorrectiveAction, validateSupplierResponse, type SupplierCorrectiveActionStatus } from "./supplier-corrective-action.logic.js";

export const supplierCorrectiveActionRouter = Router();
supplierCorrectiveActionRouter.use(authenticate);
supplierCorrectiveActionRouter.use("/:organizationId", requireOrganization);
const objectId = z.string().refine(mongoose.isValidObjectId);
const createSchema = z.object({
  supplierId: objectId, nonConformanceId: objectId.optional(),
  reference: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_-]+$/),
  title: z.string().trim().min(3).max(180),
  problemStatement: z.string().trim().min(10).max(3000),
  requestedResponse: z.string().trim().min(10).max(3000),
  priority: z.enum(["low", "normal", "high", "critical"]).default("normal"),
  dueDate: z.string().datetime(),
  evidence: z.array(z.object({ label: z.string().trim().min(1).max(160), reference: z.string().trim().min(1).max(500), mediaType: z.string().trim().max(120).optional() })).max(20).default([]),
});
const responseSchema = z.object({ rootCause: z.string().trim().min(3).max(3000), containment: z.string().trim().min(3).max(2000), correctiveAction: z.string().trim().min(3).max(3000), preventiveAction: z.string().trim().min(3).max(3000) });
const transitionSchema = z.object({
  status: z.enum(["issued", "response_received", "under_review", "accepted", "verified", "closed"]),
  response: responseSchema.optional(),
  decision: z.enum(["accepted", "rejected"]).optional(),
  notes: z.string().trim().max(2000).optional(),
  verificationResult: z.enum(["effective", "ineffective"]).optional(),
});

supplierCorrectiveActionRouter.get("/:organizationId/supplier-corrective-actions", requirePermission("suppliers:read"), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const filter: Record<string, unknown> = { organizationId: req.organizationMembership!.organizationId };
    if (typeof req.query.status === "string" && ["draft","issued","response_received","under_review","accepted","verified","closed"].includes(req.query.status)) filter.status = req.query.status;
    if (typeof req.query.supplierId === "string" && mongoose.isValidObjectId(req.query.supplierId)) filter.supplierId = req.query.supplierId;
    const [items, total] = await Promise.all([
      SupplierCorrectiveAction.find(filter).sort({ dueDate: 1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate("supplierId", "code name status").populate("nonConformanceId", "code title severity").populate("sourceAuditId", "reference title status").populate("createdBy", "fullName email").lean(),
      SupplierCorrectiveAction.countDocuments(filter),
    ]);
    res.json({ items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

supplierCorrectiveActionRouter.post("/:organizationId/supplier-corrective-actions", requirePermission("suppliers:manage"), async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; }
    const organizationId = req.organizationMembership!.organizationId;
    const supplier = await Supplier.findOne({ _id: parsed.data.supplierId, organizationId, status: { $ne: "suspended" } }).select("_id").lean();
    if (!supplier) { res.status(404).json({ error: { code: "SUPPLIER_NOT_FOUND", message: "Supplier was not found in this organization." } }); return; }
    if (parsed.data.nonConformanceId) {
      const nc = await NonConformance.findOne({ _id: parsed.data.nonConformanceId, organizationId, supplierId: supplier._id }).select("_id").lean();
      if (!nc) { res.status(404).json({ error: { code: "NON_CONFORMANCE_NOT_FOUND", message: "Linked supplier non-conformance was not found in this organization." } }); return; }
    }
    if (new Date(parsed.data.dueDate) <= new Date()) { res.status(400).json({ error: { code: "INVALID_DUE_DATE", message: "Due date must be in the future." } }); return; }
    const item = await SupplierCorrectiveAction.create({ ...parsed.data, organizationId, dueDate: new Date(parsed.data.dueDate), createdBy: req.auth!.userId });
    await AuditEvent.create({ organizationId, actorUserId: req.auth!.userId, action: "quality.supplier_corrective_action.created", targetType: "supplier_corrective_action", targetId: item.id, metadata: { reference: item.reference, supplierId: String(supplier._id) }, ipAddress: req.ip });
    res.status(201).json({ item });
  } catch (error) { next(error); }
});

supplierCorrectiveActionRouter.get("/:organizationId/supplier-corrective-actions/:actionId", requirePermission("suppliers:read"), async (req, res, next) => {
  try {
    const item = await SupplierCorrectiveAction.findOne({ _id: req.params.actionId, organizationId: req.organizationMembership!.organizationId }).populate("supplierId", "code name status").populate("nonConformanceId", "code title severity").populate("createdBy", "fullName email").populate("review.reviewedBy", "fullName email").populate("verification.verifiedBy", "fullName email").lean();
    if (!item) { res.status(404).json({ error: { code: "SUPPLIER_CORRECTIVE_ACTION_NOT_FOUND", message: "Supplier corrective action was not found." } }); return; }
    res.json({ item });
  } catch (error) { next(error); }
});

supplierCorrectiveActionRouter.patch("/:organizationId/supplier-corrective-actions/:actionId/status", requirePermission("suppliers:manage"), async (req, res, next) => {
  try {
    const parsed = transitionSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; }
    const organizationId = req.organizationMembership!.organizationId;
    const item = await SupplierCorrectiveAction.findOne({ _id: req.params.actionId, organizationId });
    if (!item) { res.status(404).json({ error: { code: "SUPPLIER_CORRECTIVE_ACTION_NOT_FOUND", message: "Supplier corrective action was not found." } }); return; }
    const nextStatus = parsed.data.status as SupplierCorrectiveActionStatus;
    if (!canTransitionSupplierCorrectiveAction(item.status as SupplierCorrectiveActionStatus, nextStatus)) { res.status(409).json({ error: { code: "INVALID_STATUS_TRANSITION", message: "This supplier corrective action transition is not allowed." } }); return; }
    if (nextStatus === "response_received") {
      if (!parsed.data.response || !validateSupplierResponse(parsed.data.response)) { res.status(400).json({ error: { code: "SUPPLIER_RESPONSE_REQUIRED", message: "Root cause, containment, corrective action and preventive action are required." } }); return; }
      item.supplierResponse = { ...parsed.data.response, submittedAt: new Date() };
    }
    if (nextStatus === "under_review" && !item.supplierResponse?.submittedAt) { res.status(409).json({ error: { code: "RESPONSE_NOT_RECEIVED", message: "A complete supplier response is required before review." } }); return; }
    if (nextStatus === "accepted" || (item.status === "under_review" && nextStatus === "issued")) {
      if (!parsed.data.decision || (nextStatus === "accepted" && parsed.data.decision !== "accepted") || (nextStatus === "issued" && parsed.data.decision !== "rejected")) { res.status(400).json({ error: { code: "REVIEW_DECISION_REQUIRED", message: "Provide an accepted or rejected review decision." } }); return; }
      item.review = { decision: parsed.data.decision, notes: parsed.data.notes, reviewedBy: req.auth!.userId, reviewedAt: new Date() };
    }
    let actualStatus: SupplierCorrectiveActionStatus = nextStatus;
    if (nextStatus === "verified") {
      if (!parsed.data.verificationResult || !parsed.data.notes?.trim()) { res.status(400).json({ error: { code: "VERIFICATION_REQUIRED", message: "A verification result and notes are required." } }); return; }
      item.verification = { result: parsed.data.verificationResult, notes: parsed.data.notes, verifiedBy: req.auth!.userId, verifiedAt: new Date() };
      if (parsed.data.verificationResult === "ineffective") actualStatus = "accepted";
    }
    if (nextStatus === "closed" && item.verification?.result !== "effective") { res.status(409).json({ error: { code: "EFFECTIVE_VERIFICATION_REQUIRED", message: "Only an effectively verified action can be closed." } }); return; }
    if (nextStatus === "issued") item.issuedAt = new Date();
    item.status = actualStatus;
    if (actualStatus === "closed") item.closedAt = new Date();
    await item.save();
    await AuditEvent.create({ organizationId, actorUserId: req.auth!.userId, action: "quality.supplier_corrective_action.status_changed", targetType: "supplier_corrective_action", targetId: item.id, metadata: { status: item.status, reviewDecision: item.review?.decision, verificationResult: item.verification?.result }, ipAddress: req.ip });
    res.json({ item });
  } catch (error) { next(error); }
});
