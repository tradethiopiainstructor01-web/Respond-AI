import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

// Single document with key "global".
const SettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    aiEnabled: { type: Boolean, default: true },
    // Telegram welcome: sent once to each new contact of a TradeEthiopia staff
    // account; after that the AI doesn't reply on Telegram (staff answer personally).
    telegramWelcomeEnabled: { type: Boolean, default: false },
    telegramWelcomeText: { type: String, default: "" },
  },
  { timestamps: true },
);

export type SettingsDoc = InferSchemaType<typeof SettingsSchema>;

export const Settings: Model<SettingsDoc> =
  models.Settings ?? model<SettingsDoc>("Settings", SettingsSchema);
