import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const DepartmentSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    // Hidden departments stay on existing users but can't be chosen at sign-up.
    active: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export type DepartmentDoc = InferSchemaType<typeof DepartmentSchema>;

export const Department: Model<DepartmentDoc> =
  models.Department ?? model<DepartmentDoc>("Department", DepartmentSchema);
