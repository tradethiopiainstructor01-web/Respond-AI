import Link from "next/link";
import { Types } from "mongoose";
import { requireUser } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { CHANNEL_LABELS, type HandledBy } from "@/lib/constants";
import { markFollowUpDoneAction } from "@/actions/assistant";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, EmptyState, PageHeader, formatDateTime } from "@/components/ui";
import { Message } from "@/models/Message";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "needs-human", label: "Needs follow-up" },
  { key: "ai", label: "Answered by AI" },
  { key: "skipped-exception", label: "Exceptions" },
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

const PAGE_SIZE = 25;

const HANDLED_BADGE: Record<HandledBy, { color: "green" | "gold" | "gray"; label: string }> = {
  ai: { color: "green", label: "AI replied" },
  "needs-human": { color: "gold", label: "Needs follow-up" },
  "skipped-exception": { color: "gray", label: "Exception – not replied" },
};

export default async function MessagesPage({ searchParams }: PageProps<"/messages">) {
  const user = await requireUser();
  const sp = await searchParams;
  const filter: FilterKey = FILTERS.some((f) => f.key === sp.filter) ? (sp.filter as FilterKey) : "all";
  const page = Math.max(1, Number(sp.page) || 1);

  await connectDB();
  const query = {
    userId: new Types.ObjectId(user.id),
    ...(filter === "all" ? {} : { handledBy: filter }),
  };
  const [messages, total] = await Promise.all([
    Message.find(query).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    Message.countDocuments(query),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (f: FilterKey, p = 1) => `/messages?filter=${f}${p > 1 ? `&page=${p}` : ""}`;

  return (
    <>
      <PageHeader title="Messages" description="Messages your assistant has seen on your connected channels, and what it did." />

      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={href(f.key)}
            className={`rounded-full px-3 py-1 text-sm font-medium ${
              filter === f.key ? "bg-navy-900 text-white" : "bg-white text-navy-900 ring-1 ring-navy-100 hover:bg-navy-50"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      {messages.length === 0 ? (
        <EmptyState>
          No messages yet. They appear here once you{" "}
          <Link href="/connections" className="font-medium text-navy-700 underline">connect a channel</Link> and people write to you.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {messages.map((m) => {
            const badge = m.handledBy ? HANDLED_BADGE[m.handledBy] : null;
            return (
              <li key={String(m._id)} className="card">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <Badge color="navy">{CHANNEL_LABELS[m.channel]}</Badge>
                  {m.direction === "out" ? (
                    <Badge>Sent by you</Badge>
                  ) : badge ? (
                    <Badge color={badge.color}>{m.channel === "email" && m.handledBy === "ai" ? "AI draft saved" : badge.label}</Badge>
                  ) : null}
                  {m.handledBy === "needs-human" && m.followUpDone ? <Badge color="green">Followed up</Badge> : null}
                  <span>{m.fromName ? `${m.fromName} (${m.from})` : m.from}</span>
                  <span className="ml-auto">{formatDateTime(m.createdAt)}</span>
                </div>
                <p className="mt-2 text-sm whitespace-pre-line">{m.text}</p>
                {m.aiReply ? (
                  <div className="mt-3 rounded-lg border-l-4 border-gold-500 bg-gold-100/50 px-3 py-2 text-sm">
                    <p className="mb-1 text-xs font-semibold text-gold-600">
                      {m.channel === "email" ? "Draft saved in Gmail (check and send it there)" : "Assistant replied"}
                    </p>
                    <p className="whitespace-pre-line">{m.aiReply}</p>
                  </div>
                ) : m.handledBy === "needs-human" && m.direction === "in" ? (
                  <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">No reply was sent. Please answer personally.</p>
                ) : null}
                {m.handledBy === "needs-human" && m.note ? <p className="mt-2 text-xs text-slate-500">Why: {m.note}</p> : null}
                {m.handledBy === "needs-human" ? (
                  <ActionForm action={markFollowUpDoneAction} className="mt-3">
                    <input type="hidden" name="id" value={String(m._id)} />
                    <input type="hidden" name="done" value={m.followUpDone ? "false" : "true"} />
                    <SubmitButton className="btn btn-ghost px-3 py-1 text-xs" pendingText="Updating…">
                      {m.followUpDone ? "Mark as still open" : "Mark as followed up"}
                    </SubmitButton>
                  </ActionForm>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 ? (
        <nav className="mt-6 flex items-center justify-between text-sm" aria-label="Pagination">
          {page > 1 ? <Link href={href(filter, page - 1)} className="btn btn-ghost">Newer</Link> : <span />}
          <span className="text-slate-500">Page {page} of {pages}</span>
          {page < pages ? <Link href={href(filter, page + 1)} className="btn btn-ghost">Older</Link> : <span />}
        </nav>
      ) : null}
    </>
  );
}
