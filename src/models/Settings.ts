import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

// Single document with key "global".
const SettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    aiEnabled: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type SettingsDoc = InferSchemaType<typeof SettingsSchema>;

export const Settings: Model<SettingsDoc> =
  models.Settings ?? model<SettingsDoc>("Settings", SettingsSchema);
