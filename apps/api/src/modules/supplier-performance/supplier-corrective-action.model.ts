import { Schema, model } from "mongoose";

const evidenceSchema = new Schema({
  label: { type: String, required: true, trim: true, maxlength: 160 },
  reference: { type: String, required: true, trim: true, maxlength: 500 },
  mediaType: { type: String, trim: true, maxlength: 120 },
  addedAt: { type: Date, required: true, default: Date.now },
}, { _id: false });

const supplierCorrectiveActionSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  reference: { type: String, required: true, uppercase: true, trim: true, maxlength: 40 },
  supplierId: { type: Schema.Types.ObjectId, ref: "Supplier", required: true },
  nonConformanceId: { type: Schema.Types.ObjectId, ref: "NonConformance" },
  sourceAuditId: { type: Schema.Types.ObjectId, ref: "SupplierAudit" },
  sourceFindingKey: { type: String, trim: true, lowercase: true, maxlength: 48 },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  problemStatement: { type: String, required: true, trim: true, maxlength: 3000 },
  requestedResponse: { type: String, required: true, trim: true, maxlength: 3000 },
  priority: { type: String, enum: ["low", "normal", "high", "critical"], default: "normal" },
  status: { type: String, enum: ["draft", "issued", "response_received", "under_review", "accepted", "verified", "closed"], default: "draft" },
  dueDate: { type: Date, required: true },
  supplierResponse: {
    rootCause: { type: String, trim: true, maxlength: 3000 },
    containment: { type: String, trim: true, maxlength: 2000 },
    correctiveAction: { type: String, trim: true, maxlength: 3000 },
    preventiveAction: { type: String, trim: true, maxlength: 3000 },
    submittedAt: Date,
  },
  review: { decision: { type: String, enum: ["accepted", "rejected"] }, notes: { type: String, trim: true, maxlength: 2000 }, reviewedBy: { type: Schema.Types.ObjectId, ref: "User" }, reviewedAt: Date },
  verification: { result: { type: String, enum: ["effective", "ineffective"] }, notes: { type: String, trim: true, maxlength: 2000 }, verifiedBy: { type: Schema.Types.ObjectId, ref: "User" }, verifiedAt: Date },
  evidence: { type: [evidenceSchema], default: [] },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  issuedAt: Date,
  closedAt: Date,
}, { timestamps: true, versionKey: false });

supplierCorrectiveActionSchema.index({ organizationId: 1, reference: 1 }, { unique: true });
supplierCorrectiveActionSchema.index({ organizationId: 1, supplierId: 1, status: 1, dueDate: 1 });
supplierCorrectiveActionSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
supplierCorrectiveActionSchema.index({ organizationId: 1, sourceAuditId: 1, sourceFindingKey: 1 }, { unique: true, partialFilterExpression: { sourceAuditId: { $exists: true }, sourceFindingKey: { $exists: true } } });
export const SupplierCorrectiveAction = model("SupplierCorrectiveAction", supplierCorrectiveActionSchema);
