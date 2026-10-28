"use server";

import { revalidatePath } from "next/cache";
import { connectDB } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { isValidDepartment } from "@/lib/departments";
import { objectId, type ActionState } from "@/lib/validation";
import { User } from "@/models/User";

/** Approve or reject a sign-up. Approving can also correct the department. */
export async function reviewSignupAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = objectId.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "Invalid account." };
  const decision = formData.get("decision");
  if (decision !== "approve" && decision !== "reject") return { ok: false, message: "Choose approve or reject." };
  if (id.data === admin.id) return { ok: false, message: "You can't review your own account." };

  await connectDB();
  const user = await User.findById(id.data);
  if (!user) return { ok: false, message: "Account not found." };

  if (decision === "approve") {
    // Empty department (and no job title) = personal use.
    const department = String(formData.get("department") ?? user.department ?? "").trim();
    if (department && !(await isValidDepartment(department, { allowHidden: true }))) return { ok: false, message: "Choose a department." };
    user.department = department;
    user.approvalStatus = "approved";
    user.active = true;
  } else {
    user.approvalStatus = "rejected";
  }
  await user.save();

  await audit(admin, decision === "approve" ? "staff.approve" : "staff.reject", { type: "user", id: id.data }, `${user.name} <${user.email}>, ${user.department}`);
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: decision === "approve" ? `${user.name} can now log in.` : `${user.name}'s sign-up was rejected. The email stays blocked.`,
  };
}
