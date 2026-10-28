"use server";

import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { audit } from "@/lib/audit";
import { isValidDepartment } from "@/lib/departments";
import { parseForm, SignupSchema } from "@/lib/validation";
import { User } from "@/models/User";
import { Profile } from "@/models/Profile";

export type SignupState = { ok: boolean; message: string } | null;

/** Public self sign-up. The account stays "pending" until an admin approves it. */
export async function signupAction(_prev: SignupState, formData: FormData): Promise<SignupState> {
  const { ok, data, error } = parseForm(SignupSchema, formData);
  if (!ok) return { ok: false, message: error };
  if (data.department && !(await isValidDepartment(data.department))) return { ok: false, message: "Choose your department from the list." };

  await connectDB();
  const existing = await User.findOne({ email: data.email }, { approvalStatus: 1 }).lean();
  if (existing) {
    return {
      ok: false,
      message:
        existing.approvalStatus === "rejected"
          ? "This email can't be used to sign up. Please contact an administrator."
          : "An account with this email already exists. Log in instead, or ask an administrator to reset your password.",
    };
  }

  try {
    const user = await User.create({
      name: data.name,
      email: data.email,
      department: data.department,
      jobTitle: data.jobTitle,
      passwordHash: await bcrypt.hash(data.password, 12),
      role: "staff",
      approvalStatus: "pending",
    });
    await Profile.create({ userId: user._id });
    await audit({ id: user.id, name: user.name }, "auth.signup", { type: "user", id: user.id }, `${user.email}, ${user.department}`);
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return { ok: false, message: "An account with this email already exists." };
    throw err;
  }

  return { ok: true, message: "" };
}
