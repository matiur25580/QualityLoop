import { Schema, model } from "mongoose";

const facilitySchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  code: { type: String, required: true, uppercase: true, trim: true, maxlength: 32 },
  name: { type: String, required: true, trim: true, maxlength: 140 },
  timezone: { type: String, default: "UTC", maxlength: 80 },
  address: { line1: String, city: String, region: String, postalCode: String, country: String },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, versionKey: false });
facilitySchema.index({ organizationId: 1, code: 1 }, { unique: true });
export const Facility = model("Facility", facilitySchema);

const supplierSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  code: { type: String, required: true, uppercase: true, trim: true, maxlength: 32 },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  contactName: { type: String, trim: true, maxlength: 120 },
  contactEmail: { type: String, lowercase: true, trim: true, maxlength: 254 },
  status: { type: String, enum: ["active", "under_review", "suspended"], default: "active" },
  certifications: [{ name: { type: String, required: true, maxlength: 120 }, reference: { type: String, maxlength: 120 }, expiresAt: Date }],
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, versionKey: false });
supplierSchema.index({ organizationId: 1, code: 1 }, { unique: true });
export const Supplier = model("Supplier", supplierSchema);

const productSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  sku: { type: String, required: true, uppercase: true, trim: true, maxlength: 64 },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  category: { type: String, trim: true, maxlength: 100 },
  unitOfMeasure: { type: String, required: true, trim: true, maxlength: 24 },
  status: { type: String, enum: ["active", "retired"], default: "active" },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, versionKey: false });
productSchema.index({ organizationId: 1, sku: 1 }, { unique: true });
export const Product = model("Product", productSchema);

const checkpointSchema = new Schema({
  key: { type: String, required: true, trim: true, lowercase: true, maxlength: 48 },
  label: { type: String, required: true, trim: true, maxlength: 180 },
  valueType: { type: String, enum: ["number", "text", "boolean"], required: true },
  required: { type: Boolean, default: true },
  unit: { type: String, maxlength: 24 },
  acceptance: {
    min: Number, max: Number, expected: Schema.Types.Mixed, allowedValues: [{ type: String, maxlength: 120 }],
  },
}, { _id: false });
const inspectionPlanSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  code: { type: String, required: true, uppercase: true, trim: true, maxlength: 32 },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, trim: true, maxlength: 2000 },
  inspectionType: { type: String, enum: ["incoming", "in_process", "final"], required: true },
  version: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ["draft", "active", "retired"], default: "draft" },
  checkpoints: { type: [checkpointSchema], required: true, validate: (v: unknown[]) => v.length > 0 && v.length <= 50 },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  activatedAt: Date,
}, { timestamps: true, versionKey: false });
inspectionPlanSchema.index({ organizationId: 1, code: 1, version: 1 }, { unique: true });
inspectionPlanSchema.index({ organizationId: 1, status: 1, inspectionType: 1 });
export const InspectionPlan = model("InspectionPlan", inspectionPlanSchema);

const inspectionResultSchema = new Schema({
  checkpointKey: { type: String, required: true },
  value: { type: Schema.Types.Mixed },
  notes: { type: String, maxlength: 1000 },
  outcome: { type: String, enum: ["pass", "fail", "not_applicable"], required: true },
}, { _id: false });
const inspectionSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  inspectionNumber: { type: String, required: true, uppercase: true },
  planId: { type: Schema.Types.ObjectId, ref: "InspectionPlan", required: true },
  planSnapshot: { type: Schema.Types.Mixed, required: true },
  facilityId: { type: Schema.Types.ObjectId, ref: "Facility", required: true },
  productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  supplierId: { type: Schema.Types.ObjectId, ref: "Supplier" },
  lotNumber: { type: String, required: true, trim: true, maxlength: 80 },
  status: { type: String, enum: ["draft", "submitted"], default: "draft" },
  outcome: { type: String, enum: ["pending", "pass", "fail"], default: "pending" },
  results: { type: [inspectionResultSchema], default: [] },
  performedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  submittedAt: Date,
}, { timestamps: true, versionKey: false });
inspectionSchema.index({ organizationId: 1, inspectionNumber: 1 }, { unique: true });
inspectionSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
inspectionSchema.index({ organizationId: 1, productId: 1, lotNumber: 1 });
export const Inspection = model("Inspection", inspectionSchema);

const nonConformanceSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  code: { type: String, required: true, uppercase: true },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, required: true, trim: true, maxlength: 3000 },
  severity: { type: String, enum: ["critical", "major", "minor"], required: true },
  status: { type: String, enum: ["open", "containment", "investigation", "capa", "verification", "closed"], default: "open" },
  sourceInspectionId: { type: Schema.Types.ObjectId, ref: "Inspection" },
  productId: { type: Schema.Types.ObjectId, ref: "Product" },
  supplierId: { type: Schema.Types.ObjectId, ref: "Supplier" },
  lotNumber: { type: String, maxlength: 80 },
  assignedTo: { type: Schema.Types.ObjectId, ref: "User" },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  closedAt: Date,
}, { timestamps: true, versionKey: false });
nonConformanceSchema.index({ organizationId: 1, code: 1 }, { unique: true });
nonConformanceSchema.index({ organizationId: 1, status: 1, severity: 1 });
export const NonConformance = model("NonConformance", nonConformanceSchema);

const actionItemSchema = new Schema({
  description: { type: String, required: true, trim: true, maxlength: 1000 },
  ownerId: { type: Schema.Types.ObjectId, ref: "User" },
  dueDate: { type: Date, required: true },
  status: { type: String, enum: ["open", "in_progress", "completed"], default: "open" },
}, { _id: true });
const capaSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  code: { type: String, required: true, uppercase: true },
  nonConformanceId: { type: Schema.Types.ObjectId, ref: "NonConformance", required: true },
  rootCause: { type: String, required: true, trim: true, maxlength: 3000 },
  correctiveActions: { type: [actionItemSchema], required: true, validate: (v: unknown[]) => v.length > 0 && v.length <= 30 },
  preventiveActions: { type: [actionItemSchema], default: [] },
  effectivenessCriteria: { type: String, required: true, trim: true, maxlength: 1000 },
  effectivenessResult: { type: String, enum: ["effective", "ineffective"] },
  status: { type: String, enum: ["open", "in_progress", "effectiveness_review", "closed"], default: "open" },
  dueDate: { type: Date, required: true },
  ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  closedAt: Date,
}, { timestamps: true, versionKey: false });
capaSchema.index({ organizationId: 1, code: 1 }, { unique: true });
capaSchema.index({ organizationId: 1, status: 1, dueDate: 1 });
capaSchema.index({ organizationId: 1, nonConformanceId: 1 }, { unique: true });
export const Capa = model("Capa", capaSchema);
