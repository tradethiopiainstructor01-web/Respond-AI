import Link from "next/link";
import { requireAdmin } from "@/lib/authz";
import { ACCEPTED_EXTENSIONS } from "@/lib/knowledge/extract";
import { createKnowledgeAction, uploadKnowledgeDocumentAction } from "@/actions/knowledge";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { DocumentIcon, PenIcon } from "../icons";

export default async function NewKnowledgeSourcePage({ searchParams }: PageProps<"/admin/knowledge/new">) {
  await requireAdmin();
  const { type } = await searchParams;

  return (
    <>
      <Link
        href={type ? "/admin/knowledge/new" : "/admin/knowledge"}
        className="mb-6 inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline"
      >
        <span aria-hidden="true">‹</span> Back
      </Link>

      {type === "document" ? (
        <section className="max-w-2xl">
          <h1 className="text-2xl font-bold text-navy-900">Upload a document</h1>
          <p className="mt-1 mb-6 text-sm text-slate-600">
            PDF, Word (.docx) or text files up to 4 MB. The text is read once and every assistant can use it. Only upload information any
            assistant may share with customers.
          </p>
          <ActionForm action={uploadKnowledgeDocumentAction} className="card space-y-4">
            <div>
              <label htmlFor="file" className="label">Document</label>
              <input
                id="file"
                name="file"
                type="file"
                required
                accept={ACCEPTED_EXTENSIONS.join(",")}
                className="block w-full text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-navy-900 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-navy-800"
              />
              <p className="hint">Scanned PDFs (pictures of pages) can&apos;t be read. Use a PDF with selectable text.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
              <div>
                <label htmlFor="title" className="label">Title (optional)</label>
                <input id="title" name="title" maxLength={200} className="input" placeholder="Defaults to the file name" />
              </div>
              <div>
                <label htmlFor="category" className="label">Category</label>
                <input id="category" name="category" maxLength={80} className="input" placeholder="General" />
              </div>
            </div>
            <SubmitButton pendingText="Reading document…">Upload</SubmitButton>
          </ActionForm>
        </section>
      ) : type === "text" ? (
        <section className="max-w-2xl">
          <h1 className="text-2xl font-bold text-navy-900">Write a guide</h1>
          <p className="mt-1 mb-6 text-sm text-slate-600">
            Short, factual notes work best: office hours and address, services, upcoming events, how to register, common questions.
          </p>
          <ActionForm action={createKnowledgeAction} className="card space-y-4">
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
              <div>
                <label htmlFor="title" className="label">Title</label>
                <input id="title" name="title" required maxLength={200} className="input" placeholder="e.g. Office hours and location" />
              </div>
              <div>
                <label htmlFor="category" className="label">Category</label>
                <input id="category" name="category" maxLength={80} className="input" placeholder="General" />
              </div>
            </div>
            <div>
              <label htmlFor="content" className="label">Content</label>
              <textarea id="content" name="content" required rows={10} maxLength={150_000} className="input" />
            </div>
            <SubmitButton pendingText="Saving…">Save guide</SubmitButton>
          </ActionForm>
        </section>
      ) : (
        <section>
          <h1 className="text-2xl font-bold text-navy-900">Add Knowledge Source</h1>
          <p className="mt-1 mb-6 text-sm text-slate-600">Choose how you want to add information for the assistants.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <ChoiceCard
              href="/admin/knowledge/new?type=document"
              icon={<DocumentIcon className="size-6" />}
              title="Upload a document"
              text="PDF, Word or text file: company profile, brochures, FAQ, event guides."
            />
            <ChoiceCard
              href="/admin/knowledge/new?type=text"
              icon={<PenIcon className="size-6" />}
              title="Write a guide"
              text="Type or paste information directly: office hours, contacts, how-to steps."
            />
          </div>
        </section>
      )}
    </>
  );
}

function ChoiceCard({ href, icon, title, text }: { href: string; icon: React.ReactNode; title: string; text: string }) {
  return (
    <Link href={href} className="card group flex gap-4 transition hover:border-gold-400 hover:shadow-md">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-white group-hover:bg-navy-800">{icon}</span>
      <span>
        <span className="block font-semibold text-navy-900">{title}</span>
        <span className="mt-1 block text-sm text-slate-600">{text}</span>
      </span>
    </Link>
  );
}
