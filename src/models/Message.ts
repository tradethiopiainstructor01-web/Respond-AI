import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { CHANNELS, HANDLED_BY } from "../lib/constants";

const MessageSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    channel: { type: String, enum: CHANNELS, required: true },
    // Provider message id, made unique per channel (e.g. "<chatId>:<messageId>"
    // for Telegram). The unique index is what prevents duplicate replies.
    externalMessageId: { type: String, required: true },
    // Normalised sender identifier, used to find conversation history.
    from: { type: String, required: true },
    fromName: { type: String, default: "" },
    text: { type: String, default: "" },
    direction: { type: String, enum: ["in", "out"], required: true },
    handledBy: { type: String, enum: HANDLED_BY }, // unset for outgoing messages
    aiReply: { type: String, default: "" },
    // Why it needs a human (e.g. "AI was busy, no reply sent").
    note: { type: String, default: "" },
    // Lets staff tick off "needs human follow-up" items.
    followUpDone: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

MessageSchema.index({ channel: 1, externalMessageId: 1 }, { unique: true });
MessageSchema.index({ userId: 1, createdAt: -1 });
MessageSchema.index({ userId: 1, from: 1, createdAt: -1 });

export type MessageDoc = InferSchemaType<typeof MessageSchema>;

export const Message: Model<MessageDoc> =
  models.Message ?? model<MessageDoc>("Message", MessageSchema);
