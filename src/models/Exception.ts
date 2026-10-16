import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { EXCEPTION_CHANNELS } from "../lib/constants";

const ExceptionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    channel: { type: String, enum: EXCEPTION_CHANNELS, required: true },
    // Stored normalised (see lib/ai/exceptions.ts) so matching is exact.
    identifier: { type: String, required: true },
    label: { type: String, default: "", trim: true },
  },
  { timestamps: true },
);

ExceptionSchema.index({ userId: 1, channel: 1, identifier: 1 }, { unique: true });

export type ExceptionDoc = InferSchemaType<typeof ExceptionSchema>;

export const Exception: Model<ExceptionDoc> =
  models.Exception ?? model<ExceptionDoc>("Exception", ExceptionSchema);
