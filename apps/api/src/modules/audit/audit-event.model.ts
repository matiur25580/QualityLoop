import { Schema, model } from "mongoose";

const auditEventSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization" },
  actorUserId: { type: Schema.Types.ObjectId, ref: "User" },
  action: { type: String, required: true, maxlength: 120 },
  targetType: { type: String, required: true, maxlength: 80 },
  targetId: { type: String, maxlength: 100 },
  metadata: { type: Schema.Types.Mixed, default: {} },
  ipAddress: { type: String, maxlength: 64 },
  userAgent: { type: String, maxlength: 500 },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false, strict: "throw" });
auditEventSchema.index({ organizationId: 1, createdAt: -1 });
auditEventSchema.index({ actorUserId: 1, createdAt: -1 });
for (const operation of ["updateOne", "updateMany", "findOneAndUpdate", "deleteOne", "deleteMany", "findOneAndDelete"] as const) {
  auditEventSchema.pre(operation, function () { throw new Error("Audit events are append-only"); });
}
export const AuditEvent = model("AuditEvent", auditEventSchema);
