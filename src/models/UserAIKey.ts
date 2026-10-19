import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

// Each person's own AI provider key. Their assistant only replies with it.
const UserAIKeySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    provider: { type: String, enum: ["gemini", "openai"], required: true },
    // AES-256-GCM via lib/crypto.ts. Never sent to the browser.
    encryptedKey: { type: String, required: true, select: false },
    // Shown so people can recognise their key ("…RrXQ").
    last4: { type: String, default: "" },
    // "ok" until the provider rejects the key or the quota runs out.
    status: { type: String, enum: ["ok", "error"], default: "ok" },
    statusNote: { type: String, default: "" },
    statusAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "userAiKeys" },
);

export type UserAIKeyDoc = InferSchemaType<typeof UserAIKeySchema>;

export const UserAIKey: Model<UserAIKeyDoc> = models.UserAIKey ?? model<UserAIKeyDoc>("UserAIKey", UserAIKeySchema);
