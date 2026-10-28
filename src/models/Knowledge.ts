import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const KnowledgeSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true },
    category: { type: String, default: "General", trim: true },
    // "text" = typed by an admin; "document" = text extracted from an upload.
    sourceType: { type: String, enum: ["text", "document"], default: "text" },
    fileName: { type: String, default: "" },
    fileType: { type: String, default: "" }, // pdf | docx | txt
    fileSize: { type: Number, default: 0 }, // bytes
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
    // Empty = company knowledge (admins). Set = that person's own "My knowledge".
    ownerId: { type: Schema.Types.ObjectId, ref: "User", index: true },
  },
  { timestamps: true, collection: "knowledge" },
);

export type KnowledgeDoc = InferSchemaType<typeof KnowledgeSchema>;

export const Knowledge: Model<KnowledgeDoc> =
  models.Knowledge ?? model<KnowledgeDoc>("Knowledge", KnowledgeSchema);
