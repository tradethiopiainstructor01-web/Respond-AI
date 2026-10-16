import "server-only";
import { connectDB } from "./db";
import { Department } from "@/models/Department";

export const DEFAULT_DEPARTMENTS = ["Admin", "HR", "Finance", "TradeX", "Instructors", "Social Media", "Marketing", "Enisra"];

export type DepartmentItem = { id: string; name: string; active: boolean };

/** All departments in display order. Creates the default list the first time. */
export async function getDepartments({ activeOnly = false } = {}): Promise<DepartmentItem[]> {
  await connectDB();
  if ((await Department.estimatedDocumentCount()) === 0) {
    await Department.insertMany(
      DEFAULT_DEPARTMENTS.map((name, i) => ({ name, order: i })),
      { ordered: false },
    ).catch(() => undefined); // another request may have inserted them at the same time
  }
  const docs = await Department.find(activeOnly ? { active: true } : {}).sort({ order: 1, name: 1 }).lean();
  return docs.map((d) => ({ id: String(d._id), name: d.name, active: d.active }));
}

/** True if `name` is an existing department (active ones only, unless allowHidden). */
export async function isValidDepartment(name: string, { allowHidden = false } = {}): Promise<boolean> {
  const list = await getDepartments({ activeOnly: !allowHidden });
  return list.some((d) => d.name === name);
}
