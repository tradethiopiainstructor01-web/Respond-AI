import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/authz";
import { appUrl } from "@/lib/app-url";
import { authUrl, CALLBACK_PATH, googleConfig } from "@/lib/google/oauth";

// Starts "Sign in with Google" for the logged-in person's Gmail.
export async function GET() {
  const base = await appUrl();
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(`${base}/login`);
  if (!googleConfig()) return NextResponse.redirect(`${base}/connections/gmail?error=not-configured`);

  const state = randomBytes(24).toString("hex");
  const res = NextResponse.redirect(authUrl(state, `${base}${CALLBACK_PATH}`));
  res.cookies.set("g_oauth_state", state, {
    httpOnly: true,
    secure: base.startsWith("https://"),
    sameSite: "lax",
    path: "/api/google",
    maxAge: 600,
  });
  return res;
}
