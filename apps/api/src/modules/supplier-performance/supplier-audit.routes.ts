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
const transitionSchema = z.object({
  status: z.enum(["scheduled", "in_progress", "submitted", "accepted", "closed"]),
  results: z.array(z.object({ key: z.string().trim().min(1).max(48), outcome: z.enum(["pass", "fail", "not_applicable"]), notes: z.string().trim().max(2000).optional(), severity: z.enum(["critical", "major", "minor"]).optional(), evidence: z.string().trim().max(500).optional() })).max(40).optional(),
  decision: z.enum(["accepted", "rework"]).optional(),
  notes: z.string().trim().max(2000).optional(),
});
