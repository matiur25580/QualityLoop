import { Router, type Request } from "express";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { z } from "zod";
import { authenticate, requireOrganization, requirePermission } from "../auth/auth.middleware.js";
import { AuditEvent } from "../audit/audit-event.model.js";
import { Membership } from "../organizations/membership.model.js";
import { Facility, Supplier, Product, InspectionPlan, Inspection, NonConformance, Capa } from "./quality.models.js";
import { evaluateInspection, canTransitionCapa, canTransitionNonConformance, type CheckpointDefinition } from "./quality.logic.js";

export const qualityRouter = Router();
qualityRouter.use(authenticate);
qualityRouter.use("/:organizationId", requireOrganization);
const orgId = (req: Request) => req.organizationMembership!.organizationId;
const pageParams = (req: Request) => ({ limit: Math.min(Math.max(Number(req.query.limit) || 25, 1), 100), skip: (Math.max(Number(req.query.page) || 1, 1) - 1) * Math.min(Math.max(Number(req.query.limit) || 25, 1), 100) });
async function audit(req: Request, action: string, targetType: string, targetId: string, metadata: Record<string, unknown> = {}) {
  await AuditEvent.create({ organizationId: orgId(req), actorUserId: req.auth!.userId, action, targetType, targetId, metadata, ipAddress: req.ip });
}
function generatedCode(prefix: string): string { return prefix + "-" + Date.now().toString(36).toUpperCase() + "-" + randomBytes(3).toString("hex").toUpperCase(); }
const code = z.string().trim().min(2).max(32).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/).transform(v => v.toUpperCase());
const objectId = z.string().refine(value => mongoose.isValidObjectId(value), "A valid ID is required.");

const facilityInput = z.object({
  code, name: z.string().trim().min(2).max(140), timezone: z.string().trim().max(80).optional(),
  address: z.object({ line1: z.string().max(160).optional(), city: z.string().max(100).optional(), region: z.string().max(100).optional(), postalCode: z.string().max(24).optional(), country: z.string().max(80).optional() }).optional(),
});
qualityRouter.get("/:organizationId/facilities", requirePermission("facilities:read"), async (req, res, next) => {
  try { const { limit, skip } = pageParams(req); const filter: Record<string, unknown> = { organizationId: orgId(req) }; if (req.query.status) filter.status = req.query.status; const [items, total] = await Promise.all([Facility.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(), Facility.countDocuments(filter)]); res.json({ items, pagination: { limit, page: Math.floor(skip / limit) + 1, total } }); }
  catch (error) { next(error); }
});
qualityRouter.post("/:organizationId/facilities", requirePermission("facilities:manage"), async (req, res, next) => {
  try { const parsed = facilityInput.safeParse(req.body); if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; } const item = await Facility.create({ ...parsed.data, organizationId: orgId(req), createdBy: req.auth!.userId }); await audit(req, "quality.facility.created", "facility", item.id, { code: item.code }); res.status(201).json({ item }); }
  catch (error) { next(error); }
});

const supplierInput = z.object({ code, name: z.string().trim().min(2).max(160), contactName: z.string().trim().max(120).optional(), contactEmail: z.string().trim().email().max(254).optional() });
qualityRouter.get("/:organizationId/suppliers", requirePermission("suppliers:read"), async (req, res, next) => {
  try { const { limit, skip } = pageParams(req); const filter: Record<string, unknown> = { organizationId: orgId(req) }; if (req.query.status) filter.status = req.query.status; const [items, total] = await Promise.all([Supplier.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(), Supplier.countDocuments(filter)]); res.json({ items, pagination: { limit, page: Math.floor(skip / limit) + 1, total } }); }
  catch (error) { next(error); }
});
qualityRouter.post("/:organizationId/suppliers", requirePermission("suppliers:manage"), async (req, res, next) => {
  try { const parsed = supplierInput.safeParse(req.body); if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; } const item = await Supplier.create({ ...parsed.data, organizationId: orgId(req), createdBy: req.auth!.userId }); await audit(req, "quality.supplier.created", "supplier", item.id, { code: item.code }); res.status(201).json({ item }); }
  catch (error) { next(error); }
});

const productInput = z.object({ sku: z.string().trim().min(2).max(64).transform(v => v.toUpperCase()), name: z.string().trim().min(2).max(160), category: z.string().trim().max(100).optional(), unitOfMeasure: z.string().trim().min(1).max(24) });
qualityRouter.get("/:organizationId/products", requirePermission("products:read"), async (req, res, next) => {
  try { const { limit, skip } = pageParams(req); const filter: Record<string, unknown> = { organizationId: orgId(req) }; if (req.query.status) filter.status = req.query.status; const [items, total] = await Promise.all([Product.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(), Product.countDocuments(filter)]); res.json({ items, pagination: { limit, page: Math.floor(skip / limit) + 1, total } }); }
  catch (error) { next(error); }
});
qualityRouter.post("/:organizationId/products", requirePermission("products:manage"), async (req, res, next) => {
  try { const parsed = productInput.safeParse(req.body); if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; } const item = await Product.create({ ...parsed.data, organizationId: orgId(req), createdBy: req.auth!.userId }); await audit(req, "quality.product.created", "product", item.id, { sku: item.sku }); res.status(201).json({ item }); }
  catch (error) { next(error); }
});

const checkpointInput = z.object({
  key: z.string().trim().min(2).max(48).regex(/^[a-zA-Z0-9_-]+$/).transform(v => v.toLowerCase()),
  label: z.string().trim().min(2).max(180), valueType: z.enum(["number", "text", "boolean"]), required: z.boolean().default(true), unit: z.string().trim().max(24).optional(),
  acceptance: z.object({ min: z.number().finite().optional(), max: z.number().finite().optional(), expected: z.unknown().optional(), allowedValues: z.array(z.string().trim().min(1).max(120)).max(50).optional() }).optional(),
}).superRefine((value, context) => {
  if (value.acceptance?.min !== undefined && value.acceptance?.max !== undefined && value.acceptance.min > value.acceptance.max) context.addIssue({ code: "custom", message: "Minimum acceptance value cannot exceed maximum.", path: ["acceptance", "min"] });
});
const planInput = z.object({ code, title: z.string().trim().min(2).max(180), description: z.string().trim().max(2000).optional(), inspectionType: z.enum(["incoming", "in_process", "final"]), checkpoints: z.array(checkpointInput).min(1).max(50) }).superRefine((value, context) => {
  const keys = value.checkpoints.map(checkpoint => checkpoint.key);
  if (new Set(keys).size !== keys.length) context.addIssue({ code: "custom", message: "Checkpoint keys must be unique.", path: ["checkpoints"] });
});
qualityRouter.get("/:organizationId/inspection-plans", requirePermission("inspection-plans:read"), async (req, res, next) => {
  try { const { limit, skip } = pageParams(req); const filter: Record<string, unknown> = { organizationId: orgId(req) }; if (req.query.status) filter.status = req.query.status; if (req.query.type) filter.inspectionType = req.query.type; const [items, total] = await Promise.all([InspectionPlan.find(filter).sort({ code: 1, version: -1 }).skip(skip).limit(limit).lean(), InspectionPlan.countDocuments(filter)]); res.json({ items, pagination: { limit, page: Math.floor(skip / limit) + 1, total } }); }
  catch (error) { next(error); }
});
qualityRouter.post("/:organizationId/inspection-plans", requirePermission("inspection-plans:manage"), async (req, res, next) => {
  try {
    const parsed = planInput.safeParse(req.body); if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; }
    const previous = await InspectionPlan.findOne({ organizationId: orgId(req), code: parsed.data.code }).sort({ version: -1 }).select("version");
    const item = await InspectionPlan.create({ ...parsed.data, organizationId: orgId(req), version: (previous?.version ?? 0) + 1, createdBy: req.auth!.userId });
    await audit(req, "quality.inspection_plan.created", "inspection_plan", item.id, { code: item.code, version: item.version });
    res.status(201).json({ item });
  } catch (error) { next(error); }
});
qualityRouter.post("/:organizationId/inspection-plans/:planId/activate", requirePermission("inspection-plans:manage"), async (req, res, next) => {
  try {
    const item = await InspectionPlan.findOne({ _id: req.params.planId, organizationId: orgId(req), status: "draft" });
    if (!item) { res.status(404).json({ error: { code: "PLAN_NOT_FOUND", message: "Draft inspection plan was not found." } }); return; }
    await InspectionPlan.updateMany({ organizationId: orgId(req), code: item.code, status: "active" }, { $set: { status: "retired" } });
    item.status = "active"; item.activatedAt = new Date(); await item.save();
    await audit(req, "quality.inspection_plan.activated", "inspection_plan", item.id, { code: item.code, version: item.version });
    res.json({ item });
  } catch (error) { next(error); }
});

const inspectionCreate = z.object({ planId: objectId, facilityId: objectId, productId: objectId, supplierId: objectId.optional(), lotNumber: z.string().trim().min(1).max(80) });
qualityRouter.get("/:organizationId/inspections", requirePermission("inspections:read"), async (req, res, next) => {
  try { const { limit, skip } = pageParams(req); const filter: Record<string, unknown> = { organizationId: orgId(req) }; if (req.query.status) filter.status = req.query.status; if (req.query.outcome) filter.outcome = req.query.outcome; const [items, total] = await Promise.all([Inspection.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("planId", "code title version").populate("facilityId", "code name").populate("productId", "sku name").lean(), Inspection.countDocuments(filter)]); res.json({ items, pagination: { limit, page: Math.floor(skip / limit) + 1, total } }); }
  catch (error) { next(error); }
});
qualityRouter.post("/:organizationId/inspections", requirePermission("inspections:create"), async (req, res, next) => {
  try {
    const parsed = inspectionCreate.safeParse(req.body); if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; }
    const org = orgId(req);
    const [plan, facility, product, supplier] = await Promise.all([
      InspectionPlan.findOne({ _id: parsed.data.planId, organizationId: org, status: "active" }),
      Facility.findOne({ _id: parsed.data.facilityId, organizationId: org, status: "active" }),
      Product.findOne({ _id: parsed.data.productId, organizationId: org, status: "active" }),
      parsed.data.supplierId ? Supplier.findOne({ _id: parsed.data.supplierId, organizationId: org, status: "active" }) : Promise.resolve(null),
    ]);
    if (!plan || !facility || !product || (parsed.data.supplierId && !supplier)) { res.status(404).json({ error: { code: "QUALITY_REFERENCE_NOT_FOUND", message: "An active plan, facility, product, or supplier could not be found in this organization." } }); return; }
    const item = await Inspection.create({ ...parsed.data, organizationId: org, inspectionNumber: generatedCode("INSP"), planSnapshot: { code: plan.code, title: plan.title, version: plan.version, checkpoints: plan.checkpoints }, performedBy: req.auth!.userId });
    await audit(req, "quality.inspection.created", "inspection", item.id, { inspectionNumber: item.inspectionNumber, planCode: plan.code });
    res.status(201).json({ item });
  } catch (error) { next(error); }
});
const submitInspection = z.object({ results: z.array(z.object({ checkpointKey: z.string().min(1).max(48), value: z.unknown().optional(), notes: z.string().trim().max(1000).optional() })).max(50) });
qualityRouter.post("/:organizationId/inspections/:inspectionId/submit", requirePermission("inspections:submit"), async (req, res, next) => {
  try {
    const parsed = submitInspection.safeParse(req.body); if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; }
    const item = await Inspection.findOne({ _id: req.params.inspectionId, organizationId: orgId(req), status: "draft" });
    if (!item) { res.status(404).json({ error: { code: "INSPECTION_NOT_FOUND", message: "Draft inspection was not found." } }); return; }
    const checkpoints = item.planSnapshot.checkpoints as CheckpointDefinition[];
    const keys = checkpoints.map(checkpoint => checkpoint.key);
    const inputKeys = parsed.data.results.map(result => result.checkpointKey);
    if (inputKeys.some(key => !keys.includes(key)) || new Set(inputKeys).size !== inputKeys.length) { res.status(400).json({ error: { code: "INVALID_CHECKPOINT_RESULTS", message: "Results must contain unique keys defined by the inspection plan." } }); return; }
    const evaluation = evaluateInspection(checkpoints, parsed.data.results);
    const resultMap = new Map(parsed.data.results.map(result => [result.checkpointKey, result]));
    item.set("results", evaluation.results.map(result => ({ checkpointKey: result.checkpointKey, value: resultMap.get(result.checkpointKey)?.value, notes: resultMap.get(result.checkpointKey)?.notes, outcome: result.outcome })));
    item.outcome = evaluation.outcome; item.status = "submitted"; item.submittedAt = new Date(); await item.save();
    let nonConformance: unknown = null;
    if (evaluation.outcome === "fail") {
      const failed = evaluation.results.filter(result => result.outcome === "fail");
      const nc = await NonConformance.create({ organizationId: orgId(req), code: generatedCode("NC"), title: "Inspection failed: " + item.inspectionNumber, description: failed.map(result => result.checkpointKey + ": " + result.reason).join("\n"), severity: failed.length > 2 ? "critical" : "major", sourceInspectionId: item._id, productId: item.productId, supplierId: item.supplierId, lotNumber: item.lotNumber, createdBy: req.auth!.userId });
      nonConformance = { id: nc.id, code: nc.code, status: nc.status };
      await audit(req, "quality.nonconformance.auto_created", "non_conformance", nc.id, { inspectionId: item.id, failedCheckpoints: failed.map(result => result.checkpointKey) });
    }
    await audit(req, "quality.inspection.submitted", "inspection", item.id, { outcome: item.outcome });
    res.json({ item, evaluation, nonConformance });
  } catch (error) { next(error); }
});

qualityRouter.get("/:organizationId/non-conformances", requirePermission("nonconformances:read"), async (req, res, next) => {
  try { const { limit, skip } = pageParams(req); const filter: Record<string, unknown> = { organizationId: orgId(req) }; if (req.query.status) filter.status = req.query.status; if (req.query.severity) filter.severity = req.query.severity; const [items, total] = await Promise.all([NonConformance.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("productId", "sku name").populate("supplierId", "code name").lean(), NonConformance.countDocuments(filter)]); res.json({ items, pagination: { limit, page: Math.floor(skip / limit) + 1, total } }); }
  catch (error) { next(error); }
});
const nonConformanceInput = z.object({ title: z.string().trim().min(3).max(180), description: z.string().trim().min(5).max(3000), severity: z.enum(["critical", "major", "minor"]), productId: objectId.optional(), supplierId: objectId.optional(), lotNumber: z.string().trim().max(80).optional(), assignedTo: objectId.optional() });
qualityRouter.post("/:organizationId/non-conformances", requirePermission("nonconformances:create"), async (req, res, next) => {
  try {
    const parsed = nonConformanceInput.safeParse(req.body); if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; }
    const org = orgId(req);
    if (parsed.data.productId && !await Product.exists({ _id: parsed.data.productId, organizationId: org })) { res.status(404).json({ error: { code: "PRODUCT_NOT_FOUND" } }); return; }
    if (parsed.data.supplierId && !await Supplier.exists({ _id: parsed.data.supplierId, organizationId: org })) { res.status(404).json({ error: { code: "SUPPLIER_NOT_FOUND" } }); return; }
    if (parsed.data.assignedTo && !await Membership.exists({ organizationId: org, userId: parsed.data.assignedTo, status: "active" })) { res.status(400).json({ error: { code: "ASSIGNEE_NOT_IN_ORGANIZATION" } }); return; }
    const item = await NonConformance.create({ ...parsed.data, organizationId: org, code: generatedCode("NC"), createdBy: req.auth!.userId });
    await audit(req, "quality.nonconformance.created", "non_conformance", item.id, { code: item.code, severity: item.severity });
    res.status(201).json({ item });
  } catch (error) { next(error); }
});
qualityRouter.patch("/:organizationId/non-conformances/:nonConformanceId/status", requirePermission("nonconformances:manage"), async (req, res, next) => {
  try {
    const parsed = z.object({ status: z.enum(["open", "containment", "investigation", "capa", "verification", "closed"]) }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; }
    const item = await NonConformance.findOne({ _id: req.params.nonConformanceId, organizationId: orgId(req) });
    if (!item) { res.status(404).json({ error: { code: "NONCONFORMANCE_NOT_FOUND" } }); return; }
    if (!canTransitionNonConformance(item.status, parsed.data.status)) { res.status(409).json({ error: { code: "INVALID_STATUS_TRANSITION", message: "Non-conformance status transitions must follow the defined quality workflow." } }); return; }
    if (parsed.data.status === "verification" && !await Capa.exists({ organizationId: orgId(req), nonConformanceId: item._id, status: "closed" })) { res.status(409).json({ error: { code: "CAPA_NOT_EFFECTIVE", message: "A non-conformance can enter verification only after its linked CAPA is closed." } }); return; }
    const previousStatus = item.status; item.status = parsed.data.status; if (item.status === "closed") item.closedAt = new Date(); await item.save();
    await audit(req, "quality.nonconformance.status_changed", "non_conformance", item.id, { previousStatus, status: item.status });
    res.json({ item });
  } catch (error) { next(error); }
});

qualityRouter.get("/:organizationId/capas", requirePermission("capas:read"), async (req, res, next) => {
  try { const { limit, skip } = pageParams(req); const filter: Record<string, unknown> = { organizationId: orgId(req) }; if (req.query.status) filter.status = req.query.status; const [items, total] = await Promise.all([Capa.find(filter).sort({ dueDate: 1 }).skip(skip).limit(limit).populate("nonConformanceId", "code title status").populate("ownerId", "fullName email").lean(), Capa.countDocuments(filter)]); res.json({ items, pagination: { limit, page: Math.floor(skip / limit) + 1, total } }); }
  catch (error) { next(error); }
});
const actionInput = z.object({ description: z.string().trim().min(3).max(1000), ownerId: objectId.optional(), dueDate: z.coerce.date() });
const capaInput = z.object({ nonConformanceId: objectId, rootCause: z.string().trim().min(5).max(3000), correctiveActions: z.array(actionInput).min(1).max(30), preventiveActions: z.array(actionInput).max(30).default([]), effectivenessCriteria: z.string().trim().min(5).max(1000), dueDate: z.coerce.date(), ownerId: objectId });
qualityRouter.post("/:organizationId/capas", requirePermission("capas:manage"), async (req, res, next) => {
  try {
    const parsed = capaInput.safeParse(req.body); if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; }
    const org = orgId(req);
    const nonConformance = await NonConformance.findOne({ _id: parsed.data.nonConformanceId, organizationId: org, status: "investigation" });
    if (!nonConformance) { res.status(409).json({ error: { code: "NONCONFORMANCE_NOT_READY_FOR_CAPA", message: "A non-conformance must be in investigation before a CAPA is opened." } }); return; }
    if (!await mongoose.model("Membership").exists({ organizationId: org, userId: parsed.data.ownerId, status: "active" })) { res.status(400).json({ error: { code: "CAPA_OWNER_NOT_IN_ORGANIZATION" } }); return; }
    for (const action of [...parsed.data.correctiveActions, ...parsed.data.preventiveActions]) if (action.ownerId && !await mongoose.model("Membership").exists({ organizationId: org, userId: action.ownerId, status: "active" })) { res.status(400).json({ error: { code: "ACTION_OWNER_NOT_IN_ORGANIZATION" } }); return; }
    const item = await Capa.create({ ...parsed.data, organizationId: org, code: generatedCode("CAPA"), createdBy: req.auth!.userId });
    nonConformance.status = "capa"; await nonConformance.save();
    await audit(req, "quality.capa.created", "capa", item.id, { code: item.code, nonConformanceId: nonConformance.id });
    res.status(201).json({ item });
  } catch (error) { next(error); }
});
qualityRouter.patch("/:organizationId/capas/:capaId/actions/:actionId", requirePermission("capas:manage"), async (req, res, next) => {
  try {
    const parsed = z.object({ status: z.enum(["in_progress", "completed"]) }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; }
    const item = await Capa.findOne({ _id: req.params.capaId, organizationId: orgId(req) });
    if (!item) { res.status(404).json({ error: { code: "CAPA_NOT_FOUND" } }); return; }
    const action = [...item.correctiveActions, ...item.preventiveActions].find(entry => String(entry._id) === req.params.actionId);
    if (!action) { res.status(404).json({ error: { code: "CAPA_ACTION_NOT_FOUND" } }); return; }
    const privileged = ["owner", "admin", "quality_manager"].includes(req.organizationMembership!.role);
    if (action.ownerId && String(action.ownerId) !== String(req.auth!.userId) && !privileged) { res.status(403).json({ error: { code: "ACTION_OWNER_REQUIRED", message: "Only the assigned action owner or a quality manager can update this action." } }); return; }
    const allowed = (action.status === "open" && parsed.data.status === "in_progress") || (action.status === "in_progress" && parsed.data.status === "completed");
    if (!allowed) { res.status(409).json({ error: { code: "INVALID_ACTION_TRANSITION", message: "CAPA actions must move from open to in progress to completed." } }); return; }
    const previousStatus = action.status; action.status = parsed.data.status; await item.save();
    await audit(req, "quality.capa.action_status_changed", "capa_action", String(action._id), { capaId: item.id, previousStatus, status: action.status });
    res.json({ item });
  } catch (error) { next(error); }
});
qualityRouter.patch("/:organizationId/capas/:capaId/status", requirePermission("capas:manage"), async (req, res, next) => {
  try {
    const parsed = z.object({ status: z.enum(["open", "in_progress", "effectiveness_review", "closed"]), effectivenessResult: z.enum(["effective", "ineffective"]).optional() }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; }
    const item = await Capa.findOne({ _id: req.params.capaId, organizationId: orgId(req) });
    if (!item) { res.status(404).json({ error: { code: "CAPA_NOT_FOUND" } }); return; }
    if (!canTransitionCapa(item.status, parsed.data.status)) { res.status(409).json({ error: { code: "INVALID_STATUS_TRANSITION", message: "CAPA status transitions must follow the defined effectiveness workflow." } }); return; }
    if (item.status === "effectiveness_review" && parsed.data.status === "closed" && parsed.data.effectivenessResult !== "effective") { res.status(400).json({ error: { code: "EFFECTIVENESS_APPROVAL_REQUIRED", message: "A CAPA can close only after an effective result is recorded." } }); return; }
    if (item.status === "effectiveness_review" && parsed.data.status === "in_progress" && parsed.data.effectivenessResult !== "ineffective") { res.status(400).json({ error: { code: "INEFFECTIVE_RESULT_REQUIRED", message: "Returning a CAPA to work requires an ineffective result." } }); return; }
    if (parsed.data.status === "effectiveness_review" && [...item.correctiveActions, ...item.preventiveActions].some(action => action.status !== "completed")) { res.status(409).json({ error: { code: "CAPA_ACTIONS_INCOMPLETE", message: "All corrective and preventive actions must be completed before effectiveness review." } }); return; }
    const previousStatus = item.status; item.status = parsed.data.status; if (parsed.data.effectivenessResult) item.effectivenessResult = parsed.data.effectivenessResult; if (item.status === "closed") item.closedAt = new Date(); await item.save();
    if (item.status === "closed") await NonConformance.updateOne({ _id: item.nonConformanceId, organizationId: orgId(req), status: "capa" }, { $set: { status: "verification" } });
    await audit(req, "quality.capa.status_changed", "capa", item.id, { previousStatus, status: item.status, effectivenessResult: item.effectivenessResult });
    res.json({ item });
  } catch (error) { next(error); }
});
