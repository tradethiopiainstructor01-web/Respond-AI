import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const RateLimitSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    count: { type: Number, default: 0 },
    // MongoDB deletes the document automatically once this time has passed.
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { collection: "rateLimits" },
);

export type RateLimitDoc = InferSchemaType<typeof RateLimitSchema>;

export const RateLimit: Model<RateLimitDoc> =
  models.RateLimit ?? model<RateLimitDoc>("RateLimit", RateLimitSchema);
