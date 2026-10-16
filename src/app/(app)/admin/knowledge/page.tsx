import Link from "next/link";
import { requireAdmin } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { deleteKnowledgeAction, updateKnowledgeAction } from "@/actions/knowledge";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, formatDateTime } from "@/components/ui";
import { Knowledge } from "@/models/Knowledge";
import { User } from "@/models/User";
import { BookIcon, DocumentIcon, PenIcon } from "./icons";

// Rough guide: ~4 characters per token. Everything here is sent with every reply.
const WARN_TOKENS = 60_000;

const FILE_LABEL: Record<string, string> = { pdf: "PDF", docx: "Word", txt: "Text file" };

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default async function KnowledgePage({ searchParams }: PageProps<"/admin/knowledge">) {
  await requireAdmin();
  const sp = await searchParams;
  await connectDB();
  const entries = await Knowledge.find().sort({ updatedAt: -1 }).lean();
  const editors = await User.find({ _id: { $in: entries.map((e) => e.updatedBy).filter(Boolean) } }, { name: 1 }).lean();
  const editorName = new Map(editors.map((u) => [String(u._id), u.name]));
  const tokens = Math.round(entries.reduce((n, e) => n + e.content.length, 0) / 4);

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 border-b border-navy-100 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <BookIcon className="mt-1 size-6 text-navy-800" />
          <div>
            <h1 className="text-2xl font-bold text-navy-900">AI Knowledge Sources</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              Upload documents and write guides to give every assistant accurate, company-specific answers. Changes apply to the next message.
            </p>
          </div>
        </div>
        {entries.length ? (
          <Link href="/admin/knowledge/new" className="btn btn-primary shrink-0">
            <span aria-hidden="true">+</span> Add Knowledge Source
          </Link>
        ) : null}
      </div>

      {typeof sp.added === "string" ? (
        <p className="mb-6 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <strong>{sp.added}</strong> was added. Assistants use it from the next message.
          {sp.truncated ? " The document was very long, so only the first 150,000 characters were kept." : ""}
        </p>
      ) : null}

      {entries.length === 0 ? (
        <div className="flex flex-col items-center px-4 py-20 text-center">
          <BookIcon className="size-16 text-slate-400" />
          <h2 className="mt-6 text-lg font-semibold text-navy-900">No knowledge sources yet</h2>
          <p className="mt-2 max-w-md text-sm text-slate-600">
            Add knowledge sources to give your assistants the context they need for accurate, company-specific responses. Without them,
            assistants can only greet people and say they&apos;ll confirm.
          </p>
          <Link href="/admin/knowledge/new" className="btn btn-primary mt-6">
            <span aria-hidden="true">+</span> Add Knowledge Source
          </Link>
        </div>
      ) : (
        <>
          <p className={`mb-4 text-sm ${tokens > WARN_TOKENS ? "rounded-lg bg-gold-100 px-3 py-2 text-navy-900" : "text-slate-500"}`}>
            {entries.length} sources · about {tokens.toLocaleString()} tokens sent with every AI reply
            {tokens > WARN_TOKENS ? ". That's a lot: replies get slower and cost more. Consider removing outdated or very long documents." : ""}
          </p>
          <ul className="space-y-3">
            {entries.map((e) => {
              const id = String(e._id);
              const isDoc = e.sourceType === "document";
              return (
                <li key={id} className="card">
                  <details>
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
                        {isDoc ? <DocumentIcon className="size-5" /> : <PenIcon className="size-5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-navy-900">{e.title}</span>
                        <span className="block text-xs text-slate-500">
                          {isDoc
                            ? `${FILE_LABEL[e.fileType] ?? "Document"} · ${e.fileName}${e.fileSize ? ` · ${formatSize(e.fileSize)}` : ""}`
                            : "Written guide"}{" "}
                          · {Math.round(e.content.length / 4).toLocaleString()} tokens · Updated {formatDateTime(e.updatedAt)}
                          {e.updatedBy ? ` by ${editorName.get(String(e.updatedBy)) ?? "unknown"}` : ""}
                        </span>
                      </span>
                      <Badge color="navy">{e.category}</Badge>
                      <span className="text-xs font-medium text-navy-700">{isDoc ? "View / edit text" : "Edit"}</span>
                    </summary>
                    <ActionForm action={updateKnowledgeAction} className="mt-4 space-y-4 border-t border-navy-50 pt-4">
                      <input type="hidden" name="id" value={id} />
                      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
                        <div>
                          <label htmlFor={`title-${id}`} className="label">Title</label>
                          <input id={`title-${id}`} name="title" required maxLength={200} defaultValue={e.title} className="input" />
                        </div>
                        <div>
                          <label htmlFor={`category-${id}`} className="label">Category</label>
                          <input id={`category-${id}`} name="category" maxLength={80} defaultValue={e.category} className="input" />
                        </div>
                      </div>
                      <div>
                        <label htmlFor={`content-${id}`} className="label">{isDoc ? "Text extracted from the document" : "Content"}</label>
                        <textarea
                          id={`content-${id}`}
                          name="content"
                          required
                          rows={isDoc ? 14 : 8}
                          maxLength={150_000}
                          defaultValue={e.content}
                          className="input text-xs leading-relaxed"
                        />
                        {isDoc ? (
                          <p className="hint">This is exactly what assistants read. You can correct or shorten it; the original file isn&apos;t changed.</p>
                        ) : null}
                      </div>
                      <SubmitButton>Save</SubmitButton>
                    </ActionForm>
                    <ActionForm action={deleteKnowledgeAction} confirm={`Delete "${e.title}"?`} className="mt-2">
                      <input type="hidden" name="id" value={id} />
                      <SubmitButton className="btn btn-danger" pendingText="Deleting…">Delete source</SubmitButton>
                    </ActionForm>
                  </details>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
