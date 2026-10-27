"use server";

import { revalidatePath } from "next/cache";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { revokeToken } from "@/lib/google/oauth";
import type { ActionState } from "@/lib/validation";
import { ChannelConnection, externalIdsOf } from "@/models/ChannelConnection";

export async function disconnectGmailAction(): Promise<ActionState> {
  const user = await requireUser();
  await connectDB();
  const conn = await ChannelConnection.findOne({ userId: new Types.ObjectId(user.id), channel: "email", "externalIds.provider": "gmail" })
    .select("+encryptedRefreshToken")
    .lean();
  if (!conn) return { ok: false, message: "Gmail isn't connected." };

  // Also withdraw the app's access at Google.
  if (conn.encryptedRefreshToken) await revokeToken(decrypt(conn.encryptedRefreshToken)).catch(() => undefined);
  await ChannelConnection.deleteOne({ _id: conn._id });
  await audit(user, "gmail.disconnected", { type: "user", id: user.id }, externalIdsOf(conn).email ?? "");
  revalidatePath("/connections", "layout");
  return { ok: true, message: "Gmail disconnected." };
}
