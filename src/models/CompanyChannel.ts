import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { CONNECTION_STATUSES } from "../lib/constants";

// Company-level channel accounts that an admin connects from the dashboard:
// the Telegram bot (one), and WhatsApp numbers, Facebook Pages and Instagram
// accounts (each mapped to the staff member responsible for it).
const CompanyChannelSchema = new Schema(
  {
    channel: { type: String, enum: ["telegram", "whatsapp", "facebook", "instagram"], required: true },
    name: { type: String, default: "", trim: true },
    // e.g. { botId, username } or { phoneNumberId, wabaId, displayPhone } or { pageId } or { igUserId, username }
    externalIds: { type: Map, of: String, default: {} },
    // AES-256-GCM via lib/crypto.ts
    encryptedToken: { type: String, select: false },
    encryptedSecret: { type: String, select: false },
    assignedUserId: { type: Schema.Types.ObjectId, ref: "User" },
    status: { type: String, enum: CONNECTION_STATUSES, default: "active" },
    statusNote: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "companyChannels" },
);

CompanyChannelSchema.index({ channel: 1 });

export type CompanyChannelDoc = InferSchemaType<typeof CompanyChannelSchema>;

export const CompanyChannel: Model<CompanyChannelDoc> =
  models.CompanyChannel ?? model<CompanyChannelDoc>("CompanyChannel", CompanyChannelSchema);
