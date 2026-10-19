import "server-only";
import { Types } from "mongoose";
import { connectDB } from "../db";
import { decrypt } from "../crypto";
import type { AIProvider } from "../env";
import { UserAIKey } from "@/models/UserAIKey";

export type UserKey = { provider: AIProvider; apiKey: string; status: "ok" | "error" };

/** The staff member's own AI key, decrypted (server only). Null if they haven't added one. */
export async function getUserAIKey(userId: string): Promise<UserKey | null> {
  await connectDB();
  const doc = await UserAIKey.findOne({ userId: new Types.ObjectId(userId) }).select("+encryptedKey").lean();
  if (!doc?.encryptedKey) return null;
  try {
    return { provider: doc.provider, apiKey: decrypt(doc.encryptedKey), status: doc.status };
  } catch {
    return null; // ENCRYPTION_KEY changed; they need to add the key again
  }
}

/** Records whether the key worked, so the person and admins can see problems. */
export async function setUserAIKeyStatus(userId: string, status: "ok" | "error", note = ""): Promise<void> {
  await UserAIKey.updateOne(
    { userId: new Types.ObjectId(userId) },
    { $set: { status, statusNote: note.slice(0, 500), statusAt: new Date() } },
  );
}
