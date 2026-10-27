import { NextResponse, type NextRequest } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/authz";
import { appUrl } from "@/lib/app-url";
import { CALLBACK_PATH, emailFromIdToken, exchangeCode, GMAIL_SCOPES } from "@/lib/google/oauth";
import { ChannelConnection } from "@/models/ChannelConnection";

// Google sends the person back here after they allow access to their Gmail.
export async function GET(request: NextRequest) {
  const base = await appUrl();
  const page = `${base}/connections/gmail`;
  const fail = (reason: string) => {
    const res = NextResponse.redirect(`${page}?error=${encodeURIComponent(reason)}`);
    res.cookies.delete({ name: "g_oauth_state", path: "/api/google" });
    return res;
  };

  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(`${base}/login`);

  const params = request.nextUrl.searchParams;
  if (params.get("error")) return fail(params.get("error") === "access_denied" ? "denied" : "google");
  const state = params.get("state");
  if (!state || state !== request.cookies.get("g_oauth_state")?.value) return fail("state");
  const code = params.get("code");
  if (!code) return fail("google");

  let tokens;
  try {
    tokens = await exchangeCode(code, `${base}${CALLBACK_PATH}`);
  } catch (err) {
    console.error("Google code exchange failed", err instanceof Error ? err.message : err);
    return fail("google");
  }
  const granted = (tokens.scope ?? "").split(" ");
  if (!GMAIL_SCOPES.filter((s) => s.startsWith("https://")).every((s) => granted.includes(s))) return fail("scopes");
  if (!tokens.refresh_token) return fail("no-refresh");
  const email = emailFromIdToken(tokens.id_token);
  if (!email) return fail("google");

  await connectDB();
  await ChannelConnection.updateOne(
    { userId: new Types.ObjectId(user.id), channel: "email" },
    {
      $set: {
        externalIds: {
          provider: "gmail",
          email,
          connectedAt: String(Math.floor(Date.now() / 1000)),
          accessTokenExpiresAt: String(Date.now() + tokens.expires_in * 1000),
        },
        encryptedAccessToken: encrypt(tokens.access_token),
        encryptedRefreshToken: encrypt(tokens.refresh_token),
        status: "active",
        statusNote: "",
      },
    },
    { upsert: true },
  );
  await audit(user, "gmail.connected", { type: "user", id: user.id }, email);

  const res = NextResponse.redirect(`${page}?connected=1`);
  res.cookies.delete({ name: "g_oauth_state", path: "/api/google" });
  return res;
}
