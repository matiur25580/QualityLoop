import { Schema, model, type InferSchemaType } from "mongoose";

const userSchema = new Schema({
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  status: { type: String, enum: ["active", "suspended"], default: "active", required: true },
  lastLoginAt: { type: Date },
}, { timestamps: true, versionKey: false });
userSchema.index({ email: 1 }, { unique: true });
export type UserDocument = InferSchemaType<typeof userSchema>;
export const User = model("User", userSchema);
