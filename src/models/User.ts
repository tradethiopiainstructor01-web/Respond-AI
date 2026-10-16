import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { LANGUAGES, ROLES } from "../lib/constants";

const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: "staff", required: true },
    department: { type: String, default: "", trim: true },
    jobTitle: { type: String, default: "", trim: true },
    language: { type: String, enum: LANGUAGES, default: "en" },
    aiEnabled: { type: Boolean, default: true },
    // Deactivated users cannot log in; their history is kept.
    active: { type: Boolean, default: true },
    // Self sign-ups start as "pending" until an admin approves them.
    // Rejected accounts stay blocked so the email can't sign up again.
    // (Missing on accounts created before sign-up existed = approved.)
    approvalStatus: { type: String, enum: ["pending", "approved", "rejected"], default: "approved" },
  },
  { timestamps: true },
);

export type UserDoc = InferSchemaType<typeof UserSchema>;

export const User: Model<UserDoc> = models.User ?? model<UserDoc>("User", UserSchema);
