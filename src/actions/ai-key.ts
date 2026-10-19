"use server";

import { revalidatePath } from "next/cache";
import { Types } from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { providerLabel } from "@/lib/env";
import { verifyApiKey } from "@/lib/ai/providers";
import { parseForm, type ActionState } from "@/lib/validation";
import { UserAIKey } from "@/models/UserAIKey";

const AIKeySchema = z.object({
  provider: z.enum(["gemini", "openai"]),
  apiKey: z.string().trim().min(20, "Paste the full API key").max(500),
});

/** Saves the logged-in person's own AI key after checking it with the provider. */
export async function saveAIKeyAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const { ok, data, error } = parseForm(AIKeySchema, formData);
  if (!ok) return { ok: false, message: error };

  const problem = await verifyApiKey(data.provider, data.apiKey);
  if (problem) return { ok: false, message: problem };

  await connectDB();
  await UserAIKey.updateOne(
    { userId: new Types.ObjectId(user.id) },
    {
      $set: {
        provider: data.provider,
        encryptedKey: encrypt(data.apiKey),
        last4: data.apiKey.slice(-4),
        status: "ok",
        statusNote: "",
        statusAt: new Date(),
      },
    },
    { upsert: true },
  );
  // Never log the key itself.
  await audit(user, "ai-key.save", { type: "user", id: user.id }, providerLabel(data.provider));
  revalidatePath("/", "layout");
  return { ok: true, message: `Your ${providerLabel(data.provider)} key works and is saved. Your assistant is ready.` };
}

export async function removeAIKeyAction(): Promise<ActionState> {
  const user = await requireUser();
  await connectDB();
  await UserAIKey.deleteOne({ userId: new Types.ObjectId(user.id) });
  await audit(user, "ai-key.remove", { type: "user", id: user.id });
  revalidatePath("/", "layout");
  return { ok: true, message: "Key removed. Your assistant won't reply until you add a key again." };
}
