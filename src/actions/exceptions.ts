"use server";

import { revalidatePath } from "next/cache";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { normalizeIdentifier } from "@/lib/ai/exceptions";
import { ExceptionSchema, objectId, parseForm, type ActionState } from "@/lib/validation";
import { Exception } from "@/models/Exception";

export async function addExceptionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const { ok, data, error } = parseForm(ExceptionSchema, formData);
  if (!ok) return { ok: false, message: error };

  const identifier = normalizeIdentifier(data.identifier);
  if (!identifier) return { ok: false, message: "Identifier is required." };

  await connectDB();
  try {
    await Exception.create({ userId: user.id, channel: data.channel, identifier, label: data.label });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      return { ok: false, message: "This contact is already on your exception list." };
    }
    throw err;
  }
  await audit(user, "exception.add", { type: "user", id: user.id }, `${data.label || identifier} (${data.channel})`);
  revalidatePath("/exceptions");
  return { ok: true, message: `Added. The assistant will never reply to ${data.label || identifier}.` };
}

export async function deleteExceptionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = objectId.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "Invalid entry." };

  await connectDB();
  // Filtering by userId means staff can only delete their own entries.
  const deleted = await Exception.findOneAndDelete({ _id: id.data, userId: new Types.ObjectId(user.id) });
  if (!deleted) return { ok: false, message: "Entry not found." };
  await audit(user, "exception.delete", { type: "user", id: user.id }, deleted.label || deleted.identifier);
  revalidatePath("/exceptions");
  return { ok: true, message: "Removed." };
}
