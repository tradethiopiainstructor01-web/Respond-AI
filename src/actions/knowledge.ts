"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { requireAdmin, requireUser, type CurrentUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { ExtractError, extractDocumentText } from "@/lib/knowledge/extract";
import { KnowledgeSchema, KnowledgeUploadSchema, objectId, parseForm, type ActionState } from "@/lib/validation";
import { Knowledge } from "@/models/Knowledge";

// Two kinds of knowledge, chosen by the hidden "scope" field:
// - "company": shared company knowledge, admins only (ownerId empty)
// - "mine":    the logged-in person's own knowledge (ownerId = their id)
// The scope only picks which list to work on; permissions always come from the session.

type Scope = { actor: CurrentUser; ownerId: Types.ObjectId | null; path: string };

async function resolveScope(formData: FormData): Promise<Scope> {
  if (formData.get("scope") === "company") {
    return { actor: await requireAdmin(), ownerId: null, path: "/admin/knowledge" };
  }
  const user = await requireUser();
  return { actor: user, ownerId: new Types.ObjectId(user.id), path: "/knowledge" };
}

/** Matches entries in this scope only (company entries have no owner). */
const inScope = (s: Scope) => ({ ownerId: s.ownerId ?? null });

export async function createKnowledgeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const scope = await resolveScope(formData);
  const { ok, data, error } = parseForm(KnowledgeSchema, formData);
  if (!ok) return { ok: false, message: error };

  await connectDB();
  const entry = await Knowledge.create({ ...data, sourceType: "text", updatedBy: scope.actor.id, ...(scope.ownerId ? { ownerId: scope.ownerId } : {}) });
  await audit(scope.actor, "knowledge.create", { type: "knowledge", id: entry.id }, `${data.title}${scope.ownerId ? " (personal)" : ""}`);
  revalidatePath(scope.path);
  redirect(`${scope.path}?added=${encodeURIComponent(data.title)}`);
}

export async function uploadKnowledgeDocumentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const scope = await resolveScope(formData);
  const { ok, data, error } = parseForm(KnowledgeUploadSchema, formData);
  if (!ok) return { ok: false, message: error };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a file to upload." };

  let extracted;
  try {
    extracted = await extractDocumentText(file);
  } catch (err) {
    if (err instanceof ExtractError) return { ok: false, message: err.message };
    console.error("document extraction failed", err);
    return { ok: false, message: "The document couldn't be read." };
  }

  const title = data.title || file.name.replace(/\.[^.]+$/, "").slice(0, 200);
  await connectDB();
  const entry = await Knowledge.create({
    title,
    category: data.category,
    content: extracted.text,
    sourceType: "document",
    fileName: file.name.slice(0, 255),
    fileType: extracted.fileType,
    fileSize: file.size,
    updatedBy: scope.actor.id,
    ...(scope.ownerId ? { ownerId: scope.ownerId } : {}),
  });
  await audit(
    scope.actor,
    "knowledge.upload",
    { type: "knowledge", id: entry.id },
    `${file.name} (${extracted.text.length.toLocaleString()} characters${extracted.truncated ? ", truncated" : ""}${scope.ownerId ? ", personal" : ""})`,
  );
  revalidatePath(scope.path);
  redirect(`${scope.path}?added=${encodeURIComponent(title)}${extracted.truncated ? "&truncated=1" : ""}`);
}

export async function updateKnowledgeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const scope = await resolveScope(formData);
  const id = objectId.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "Invalid entry." };
  const { ok, data, error } = parseForm(KnowledgeSchema, formData);
  if (!ok) return { ok: false, message: error };

  await connectDB();
  const entry = await Knowledge.findOneAndUpdate({ _id: id.data, ...inScope(scope) }, { ...data, updatedBy: scope.actor.id });
  if (!entry) return { ok: false, message: "Entry not found." };
  await audit(scope.actor, "knowledge.update", { type: "knowledge", id: id.data }, data.title);
  revalidatePath(scope.path);
  return { ok: true, message: "Saved." };
}

export async function deleteKnowledgeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const scope = await resolveScope(formData);
  const id = objectId.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "Invalid entry." };

  await connectDB();
  const entry = await Knowledge.findOneAndDelete({ _id: id.data, ...inScope(scope) });
  if (!entry) return { ok: false, message: "Entry not found." };
  await audit(scope.actor, "knowledge.delete", { type: "knowledge", id: id.data }, entry.title);
  revalidatePath(scope.path);
  return { ok: true, message: "Deleted." };
}
