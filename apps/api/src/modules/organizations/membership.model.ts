import { Schema, model } from "mongoose";
const membershipSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  role: { type: String, enum: ["owner", "admin", "quality_manager", "quality_engineer", "inspector", "production_supervisor"], required: true },
  status: { type: String, enum: ["active", "suspended"], default: "active", required: true },
  invitedBy: { type: Schema.Types.ObjectId, ref: "User" },
  joinedAt: { type: Date, default: Date.now },
}, { timestamps: true, versionKey: false });
membershipSchema.index({ organizationId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ organizationId: 1, status: 1, role: 1 });
membershipSchema.index({ userId: 1, status: 1 });
export const Membership = model("Membership", membershipSchema);
