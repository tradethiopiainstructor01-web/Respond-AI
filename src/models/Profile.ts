import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { TASK_STATUSES } from "../lib/constants";

const TaskSchema = new Schema({
  title: { type: String, required: true, trim: true },
  status: { type: String, enum: TASK_STATUSES, default: "todo" },
  notes: { type: String, default: "" },
  updatedAt: { type: Date, default: Date.now },
});

const ProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    responsibilities: { type: String, default: "" },
    currentTasks: { type: [TaskSchema], default: [] },
    toneNotes: { type: String, default: "" },
    signature: { type: String, default: "" },
  },
  { timestamps: true },
);

export type ProfileDoc = InferSchemaType<typeof ProfileSchema>;

export const Profile: Model<ProfileDoc> =
  models.Profile ?? model<ProfileDoc>("Profile", ProfileSchema);
