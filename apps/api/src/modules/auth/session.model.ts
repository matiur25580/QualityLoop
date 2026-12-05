import { Schema, model } from "mongoose";

const sessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  refreshTokenHash: { type: String, required: true, unique: true, select: false },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  revokedAt: { type: Date },
  replacedBySessionId: { type: Schema.Types.ObjectId, ref: "Session" },
  userAgent: { type: String, maxlength: 500 },
  ipAddress: { type: String, maxlength: 64 },
}, { timestamps: true, versionKey: false });
sessionSchema.index({ userId: 1, revokedAt: 1 });
export const Session = model("Session", sessionSchema);
