"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import { getCurrentUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import type { ActionState } from "@/lib/validation";

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirectTo: "/dashboard",
    });
    return null;
  } catch (err) {
    if (err instanceof AuthError) {
      if (err.type === "CredentialsSignin") {
        const code = (err as AuthError & { code?: string }).code;
        if (code === "pending") {
          return { ok: false, message: "Your account is waiting for approval by an administrator. Please try again later." };
        }
        if (code === "rejected") {
          return { ok: false, message: "Your sign-up was not approved. Please contact an administrator." };
        }
        return { ok: false, message: "Incorrect email or password." };
      }
      return { ok: false, message: "Could not sign in. Please try again." };
    }
    throw err; // the successful redirect is thrown as well
  }
}

export async function logoutAction(): Promise<void> {
  const user = await getCurrentUser();
  if (user) await audit({ id: user.id, name: user.name }, "auth.logout", { type: "user", id: user.id });
  await signOut({ redirectTo: "/login" });
}
