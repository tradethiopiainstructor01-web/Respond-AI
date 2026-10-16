"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { connectDB } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { isValidDepartment } from "@/lib/departments";
import {
  objectId,
  parseForm,
  ResetPasswordSchema,
  StaffCreateSchema,
  StaffUpdateSchema,
  type ActionState,
} from "@/lib/validation";
import { User } from "@/models/User";
import { Profile } from "@/models/Profile";

const isDuplicate = (err: unknown) => (err as { code?: number }).code === 11000;

export async function createStaffAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const { ok, data, error } = parseForm(StaffCreateSchema, formData);
  if (!ok) return { ok: false, message: error };
  if (data.department && !(await isValidDepartment(data.department, { allowHidden: true }))) {
    return { ok: false, message: "Choose a department from the list." };
  }

  await connectDB();
  try {
    const { password, ...fields } = data;
    const user = await User.create({ ...fields, passwordHash: await bcrypt.hash(password, 12) });
    await Profile.create({ userId: user._id });
    await audit(admin, "staff.create", { type: "user", id: user.id }, `${user.name} <${user.email}> as ${user.role}`);
  } catch (err) {
    if (isDuplicate(err)) return { ok: false, message: "A user with this email already exists." };
    throw err;
  }
  revalidatePath("/admin/staff");
  return { ok: true, message: `Account created for ${data.name}. Share the password with them securely.` };
}

export async function updateStaffAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const { ok, data, error } = parseForm(StaffUpdateSchema, formData);
  if (!ok) return { ok: false, message: error };

  if (data.id === admin.id && data.role !== "admin") {
    return { ok: false, message: "You can't remove your own admin role." };
  }
  if (data.department && !(await isValidDepartment(data.department, { allowHidden: true }))) {
    return { ok: false, message: "Choose a department from the list." };
  }

  await connectDB();
  const { id, ...fields } = data;
  try {
    const updated = await User.findByIdAndUpdate(id, fields);
    if (!updated) return { ok: false, message: "User not found." };
  } catch (err) {
    if (isDuplicate(err)) return { ok: false, message: "Another user already has this email." };
    throw err;
  }
  await audit(admin, "staff.update", { type: "user", id }, `${fields.name}: role ${fields.role}, AI ${fields.aiEnabled ? "on" : "off"}`);
  revalidatePath("/admin/staff");
  revalidatePath(`/admin/staff/${id}`);
  return { ok: true, message: "Saved." };
}

export async function setStaffActiveAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = objectId.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "Invalid user." };
  const active = formData.get("active") === "true";
  if (id.data === admin.id && !active) return { ok: false, message: "You can't deactivate your own account." };

  await connectDB();
  const user = await User.findByIdAndUpdate(id.data, { active });
  if (!user) return { ok: false, message: "User not found." };
  await audit(admin, active ? "staff.activate" : "staff.deactivate", { type: "user", id: id.data }, user.name);
  revalidatePath("/admin/staff");
  revalidatePath(`/admin/staff/${id.data}`);
  return { ok: true, message: active ? "Account reactivated." : "Account deactivated. They can no longer log in." };
}

export async function resetPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const { ok, data, error } = parseForm(ResetPasswordSchema, formData);
  if (!ok) return { ok: false, message: error };

  await connectDB();
  const user = await User.findByIdAndUpdate(data.id, { passwordHash: await bcrypt.hash(data.password, 12) });
  if (!user) return { ok: false, message: "User not found." };
  await audit(admin, "staff.reset-password", { type: "user", id: data.id }, user.name);
  return { ok: true, message: "Password updated. Share it with them securely." };
}
