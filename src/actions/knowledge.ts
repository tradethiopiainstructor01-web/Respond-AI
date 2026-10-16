"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { ExtractError, extractDocumentText } from "@/lib/knowledge/extract";
import { KnowledgeSchema, KnowledgeUploadSchema, objectId, parseForm, type ActionState } from "@/lib/validation";
import { Knowledge } from "@/models/Knowledge";

export async function createKnowledgeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const { ok, data, error } = parseForm(KnowledgeSchema, formData);
  if (!ok) return { ok: false, message: error };

  await connectDB();
  const entry = await Knowledge.create({ ...data, sourceType: "text", updatedBy: admin.id });
  await audit(admin, "knowledge.create", { type: "knowledge", id: entry.id }, data.title);
  revalidatePath("/admin/knowledge");
  redirect(`/admin/knowledge?added=${encodeURIComponent(data.title)}`);
}

export async function uploadKnowledgeDocumentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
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
    updatedBy: admin.id,
  });
  await audit(
    admin,
    "knowledge.upload",
    { type: "knowledge", id: entry.id },
    `${file.name} (${extracted.text.length.toLocaleString()} characters${extracted.truncated ? ", truncated" : ""})`,
  );
  revalidatePath("/admin/knowledge");
  redirect(`/admin/knowledge?added=${encodeURIComponent(title)}${extracted.truncated ? "&truncated=1" : ""}`);
}

export async function updateKnowledgeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = objectId.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "Invalid entry." };
  const { ok, data, error } = parseForm(KnowledgeSchema, formData);
  if (!ok) return { ok: false, message: error };

  await connectDB();
  const entry = await Knowledge.findByIdAndUpdate(id.data, { ...data, updatedBy: admin.id });
  if (!entry) return { ok: false, message: "Entry not found." };
  await audit(admin, "knowledge.update", { type: "knowledge", id: id.data }, data.title);
  revalidatePath("/admin/knowledge");
  return { ok: true, message: "Saved." };
}

export async function deleteKnowledgeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = objectId.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "Invalid entry." };

  await connectDB();
  const entry = await Knowledge.findByIdAndDelete(id.data);
  if (!entry) return { ok: false, message: "Entry not found." };
  await audit(admin, "knowledge.delete", { type: "knowledge", id: id.data }, entry.title);
  revalidatePath("/admin/knowledge");
  return { ok: true, message: "Deleted." };
}
