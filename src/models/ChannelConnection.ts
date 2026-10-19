import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { CHANNELS, CONNECTION_STATUSES } from "../lib/constants";

const ChannelConnectionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    channel: { type: String, enum: CHANNELS, required: true },
    // e.g. { businessConnectionId, telegramUserId } or { pageId } or { phoneNumberId }
    externalIds: { type: Map, of: String, default: {} },
    // AES-256-GCM via lib/crypto.ts – never store plaintext tokens.
    encryptedAccessToken: { type: String, select: false },
    encryptedRefreshToken: { type: String, select: false },
    // Staff-owned Telegram bots: the webhook secret Telegram sends back to us.
    encryptedSecret: { type: String, select: false },
    status: { type: String, enum: CONNECTION_STATUSES, default: "pending" },
    // Human-readable explanation of the status, shown to the staff member.
    statusNote: { type: String, default: "" },
  },
  { timestamps: true, collection: "channelConnections" },
);

ChannelConnectionSchema.index({ channel: 1, "externalIds.businessConnectionId": 1 });
ChannelConnectionSchema.index({ channel: 1, "externalIds.telegramUserId": 1 });
ChannelConnectionSchema.index({ channel: 1, "externalIds.botId": 1 });

/** externalIds as a plain object, whether the doc is lean (object) or hydrated (Map). */
export function externalIdsOf(conn: { externalIds?: unknown } | null | undefined): Record<string, string> {
  const v = conn?.externalIds;
  if (v instanceof Map) return Object.fromEntries(v);
  return (v ?? {}) as Record<string, string>;
}

export type ChannelConnectionDoc = InferSchemaType<typeof ChannelConnectionSchema>;

export const ChannelConnection: Model<ChannelConnectionDoc> =
  models.ChannelConnection ??
  model<ChannelConnectionDoc>("ChannelConnection", ChannelConnectionSchema);
