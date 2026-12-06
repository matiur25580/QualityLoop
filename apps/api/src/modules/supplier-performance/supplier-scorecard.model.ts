import { Schema, model } from "mongoose";
const supplierScorecardSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  supplierId: { type: Schema.Types.ObjectId, ref: "Supplier", required: true },
  periodStart: { type: Date, required: true },
  periodEnd: { type: Date, required: true },
  metrics: {
    inspections: { type: Number, required: true, min: 0 },
    passedInspections: { type: Number, required: true, min: 0 },
    failedInspections: { type: Number, required: true, min: 0 },
    criticalNonConformances: { type: Number, required: true, min: 0 },
    majorNonConformances: { type: Number, required: true, min: 0 },
    minorNonConformances: { type: Number, required: true, min: 0 },
    weightedNonConformanceBurden: { type: Number, required: true, min: 0 },
    firstPassRate: { type: Number, required: true, min: 0, max: 100 },
  },
  score: { type: Number, required: true, min: 0, max: 100 },
  rating: { type: String, enum: ["excellent", "good", "watch", "critical"], required: true },
  methodologyVersion: { type: String, required: true, default: "supplier-quality-v1" },
  generatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, versionKey: false });
supplierScorecardSchema.index({ organizationId: 1, supplierId: 1, periodStart: 1, periodEnd: 1 }, { unique: true });
supplierScorecardSchema.index({ organizationId: 1, score: -1, periodEnd: -1 });
export const SupplierScorecard = model("SupplierScorecard", supplierScorecardSchema);
