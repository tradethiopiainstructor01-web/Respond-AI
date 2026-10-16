import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { connectDB } from "./db";
import { User } from "@/models/User";
import type { Language, Role } from "./constants";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  department: string;
  jobTitle: string;
  language: Language;
  aiEnabled: boolean;
};

/**
 * The logged-in user, loaded fresh from the database on every request so
 * deactivation and role changes take effect immediately. Cached per request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;

  await connectDB();
  const user = await User.findById(id).lean();
  if (!user || !user.active) return null;
  if (user.approvalStatus === "pending" || user.approvalStatus === "rejected") return null;

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department,
    jobTitle: user.jobTitle,
    language: user.language,
    aiEnabled: user.aiEnabled,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?error=session");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}
