import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { authenticate, requireOrganization, requirePermission } from "../auth/auth.middleware.js";
import { AuditEvent } from "../audit/audit-event.model.js";
import { Supplier } from "../quality/quality.models.js";
import { Inspection, NonConformance } from "../quality/quality.models.js";
import { SupplierScorecard } from "./supplier-scorecard.model.js";
import { calculateSupplierQualityScore } from "./scoring.js";
export const supplierPerformanceRouter = Router();
supplierPerformanceRouter.use(authenticate);
supplierPerformanceRouter.use("/:organizationId", requireOrganization);
const periodSchema = z.object({ supplierId: z.string().refine(mongoose.isValidObjectId), periodStart: z.string().datetime(), periodEnd: z.string().datetime() }).superRefine((value, ctx) => {
  if (new Date(value.periodEnd) <= new Date(value.periodStart)) ctx.addIssue({ code: "custom", message: "Period end must be after period start.", path: ["periodEnd"] });
  if (new Date(value.periodEnd).getTime() - new Date(value.periodStart).getTime() > 366 * 24 * 60 * 60 * 1000) ctx.addIssue({ code: "custom", message: "A scorecard period cannot exceed 366 days.", path: ["periodEnd"] });
});
supplierPerformanceRouter.get("/:organizationId/supplier-scorecards", requirePermission("suppliers:read"), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const filter: Record<string, unknown> = { organizationId: req.organizationMembership!.organizationId };
    if (typeof req.query.supplierId === "string" && mongoose.isValidObjectId(req.query.supplierId)) filter.supplierId = req.query.supplierId;
    if (typeof req.query.rating === "string" && ["excellent", "good", "watch", "critical"].includes(req.query.rating)) filter.rating = req.query.rating;
    const [items, total] = await Promise.all([
      SupplierScorecard.find(filter).sort({ periodEnd: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate("supplierId", "code name status").populate("generatedBy", "fullName email").lean(),
      SupplierScorecard.countDocuments(filter),
    ]);
    res.json({ items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});
supplierPerformanceRouter.post("/:organizationId/supplier-scorecards", requirePermission("suppliers:manage"), async (req, res, next) => {
  try {
    const parsed = periodSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: { code: "VALIDATION_ERROR", issues: parsed.error.issues } }); return; }
    const organizationId = req.organizationMembership!.organizationId;
    const supplier = await Supplier.findOne({ _id: parsed.data.supplierId, organizationId, status: { $ne: "inactive" } }).lean();
    if (!supplier) { res.status(404).json({ error: { code: "SUPPLIER_NOT_FOUND", message: "Supplier was not found in this organization." } }); return; }
    const periodStart = new Date(parsed.data.periodStart);
    const periodEnd = new Date(parsed.data.periodEnd);
    const duplicate = await SupplierScorecard.exists({ organizationId, supplierId: supplier._id, periodStart, periodEnd });
    if (duplicate) { res.status(409).json({ error: { code: "SCORECARD_ALREADY_EXISTS", message: "A scorecard already exists for this supplier and period." } }); return; }
    const [inspections, criticalNonConformances, majorNonConformances, minorNonConformances] = await Promise.all([
      Inspection.find({ organizationId, supplierId: supplier._id, status: "submitted", submittedAt: { $gte: periodStart, $lte: periodEnd } }).select("outcome").lean(),
      NonConformance.countDocuments({ organizationId, supplierId: supplier._id, severity: "critical", createdAt: { $gte: periodStart, $lte: periodEnd } }),
      NonConformance.countDocuments({ organizationId, supplierId: supplier._id, severity: "major", createdAt: { $gte: periodStart, $lte: periodEnd } }),
      NonConformance.countDocuments({ organizationId, supplierId: supplier._id, severity: "minor", createdAt: { $gte: periodStart, $lte: periodEnd } }),
    ]);
    const passedInspections = inspections.filter(item => item.outcome === "pass").length;
    const failedInspections = inspections.filter(item => item.outcome === "fail").length;
    const metrics = { inspections: inspections.length, passedInspections, failedInspections, criticalNonConformances, majorNonConformances, minorNonConformances };
    let calculated: ReturnType<typeof calculateSupplierQualityScore>;
    try { calculated = calculateSupplierQualityScore(metrics); }
    catch (error) { res.status(422).json({ error: { code: "INSUFFICIENT_QUALITY_DATA", message: error instanceof Error ? error.message : "Insufficient submitted inspections." } }); return; }
    const scorecard = await SupplierScorecard.create({ organizationId, supplierId: supplier._id, periodStart, periodEnd, metrics: { ...metrics, firstPassRate: calculated.firstPassRate, weightedNonConformanceBurden: calculated.weightedNonConformanceBurden }, score: calculated.score, rating: calculated.rating, methodologyVersion: "supplier-quality-v1", generatedBy: req.auth!.userId });
    await AuditEvent.create({ organizationId, actorUserId: req.auth!.userId, action: "quality.supplier_scorecard.generated", targetType: "supplier_scorecard", targetId: scorecard.id, metadata: { supplierId: String(supplier._id), periodStart, periodEnd, score: calculated.score, rating: calculated.rating }, ipAddress: req.ip });
    res.status(201).json({ item: scorecard });
  } catch (error) { next(error); }
});
supplierPerformanceRouter.get("/:organizationId/supplier-scorecards/:scorecardId", requirePermission("suppliers:read"), async (req, res, next) => {
  try {
    const item = await SupplierScorecard.findOne({ _id: req.params.scorecardId, organizationId: req.organizationMembership!.organizationId }).populate("supplierId", "code name status").populate("generatedBy", "fullName email").lean();
    if (!item) { res.status(404).json({ error: { code: "SCORECARD_NOT_FOUND", message: "Supplier scorecard was not found." } }); return; }
    res.json({ item });
  } catch (error) { next(error); }
});
