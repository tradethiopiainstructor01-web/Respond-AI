"use server";

import { revalidatePath } from "next/cache";
import { connectDB } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { getDepartments } from "@/lib/departments";
import { DepartmentNameSchema, objectId, type ActionState } from "@/lib/validation";
import { Department } from "@/models/Department";
import { User } from "@/models/User";

const isDuplicate = (err: unknown) => (err as { code?: number }).code === 11000;

export async function addDepartmentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const name = DepartmentNameSchema.safeParse(formData.get("name"));
  if (!name.success) return { ok: false, message: name.error.issues[0]?.message ?? "Invalid name" };

  const existing = await getDepartments(); // also creates the defaults on first use
  try {
    await Department.create({ name: name.data, order: existing.length });
  } catch (err) {
    if (isDuplicate(err)) return { ok: false, message: "That department already exists." };
    throw err;
  }
  await audit(admin, "department.add", { type: "department" }, name.data);
  revalidatePath("/admin/departments");
  return { ok: true, message: `${name.data} added.` };
}

export async function renameDepartmentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = objectId.safeParse(formData.get("id"));
  const name = DepartmentNameSchema.safeParse(formData.get("name"));
  if (!id.success) return { ok: false, message: "Invalid department." };
  if (!name.success) return { ok: false, message: name.error.issues[0]?.message ?? "Invalid name" };

  await connectDB();
  const dept = await Department.findById(id.data);
  if (!dept) return { ok: false, message: "Department not found." };
  const oldName = dept.name;
  if (oldName === name.data) return { ok: true, message: "No change." };

  dept.name = name.data;
  try {
    await dept.save();
  } catch (err) {
    if (isDuplicate(err)) return { ok: false, message: "Another department already has that name." };
    throw err;
  }
  // People keep their department under its new name.
  const moved = await User.updateMany({ department: oldName }, { department: name.data });
  await audit(admin, "department.rename", { type: "department", id: id.data }, `${oldName} → ${name.data} (${moved.modifiedCount} people)`);
  revalidatePath("/admin/departments");
  return { ok: true, message: "Renamed." };
}

export async function setDepartmentActiveAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = objectId.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "Invalid department." };
  const active = formData.get("active") === "true";

  await connectDB();
  const dept = await Department.findByIdAndUpdate(id.data, { active });
  if (!dept) return { ok: false, message: "Department not found." };
  await audit(admin, active ? "department.show" : "department.hide", { type: "department", id: id.data }, dept.name);
  revalidatePath("/admin/departments");
  return { ok: true, message: active ? "Shown at sign-up again." : "Hidden from sign-up. People already in it keep it." };
}
