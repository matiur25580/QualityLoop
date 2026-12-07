import { Schema, model } from "mongoose";

const criterionSchema = new Schema({
  key: { type: String, required: true, trim: true, lowercase: true, maxlength: 48 },
  label: { type: String, required: true, trim: true, maxlength: 180 },
  guidance: { type: String, trim: true, maxlength: 1000 },
}, { _id: false });
const resultSchema = new Schema({
  key: { type: String, required: true, maxlength: 48 },
  outcome: { type: String, enum: ["pass", "fail", "not_applicable"], required: true },
  notes: { type: String, trim: true, maxlength: 2000 },
  severity: { type: String, enum: ["critical", "major", "minor"] },
  evidence: { type: String, trim: true, maxlength: 500 },
  correctiveActionId: { type: Schema.Types.ObjectId, ref: "SupplierCorrectiveAction" },
}, { _id: false });
const supplierAuditSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  reference: { type: String, required: true, uppercase: true, trim: true, maxlength: 40 },
  supplierId: { type: Schema.Types.ObjectId, ref: "Supplier", required: true },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  scope: { type: String, required: true, trim: true, maxlength: 3000 },
  auditType: { type: String, enum: ["initial_qualification", "periodic", "process", "remote"], required: true },
  scheduledAt: { type: Date, required: true },
  status: { type: String, enum: ["draft", "scheduled", "in_progress", "submitted", "accepted", "closed"], default: "draft" },
  criteria: { type: [criterionSchema], required: true },
  results: { type: [resultSchema], default: [] },
  findings: { type: [resultSchema], default: [] },
  leadAuditorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  review: { decision: { type: String, enum: ["accepted", "rework"] }, notes: { type: String, trim: true, maxlength: 2000 }, reviewedBy: { type: Schema.Types.ObjectId, ref: "User" }, reviewedAt: Date },
  submittedAt: Date,
  closedAt: Date,
}, { timestamps: true, versionKey: false });
supplierAuditSchema.index({ organizationId: 1, reference: 1 }, { unique: true });
supplierAuditSchema.index({ organizationId: 1, supplierId: 1, status: 1, scheduledAt: 1 });
supplierAuditSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
supplierAuditSchema.index({ organizationId: 1, "findings.correctiveActionId": 1 });
export const SupplierAudit = model("SupplierAudit", supplierAuditSchema);
