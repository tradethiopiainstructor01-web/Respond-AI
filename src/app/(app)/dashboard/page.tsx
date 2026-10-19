import Link from "next/link";
import { Types } from "mongoose";
import { requireUser } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { getGlobalSettings } from "@/lib/settings";
import { CHANNEL_LABELS } from "@/lib/constants";
import { setMyAiAction } from "@/actions/assistant";
import { AiToggle } from "@/components/ai-toggle";
import { PendingApprovals } from "@/components/pending-approvals";
import { EmptyState, PageHeader, Stat, formatDateTime } from "@/components/ui";
import { Message } from "@/models/Message";
import { Exception } from "@/models/Exception";
import { UserAIKey } from "@/models/UserAIKey";

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

export default async function DashboardPage() {
  const user = await requireUser();
  const { aiEnabled: globalAi } = await getGlobalSettings();
  await connectDB();

  const userId = new Types.ObjectId(user.id);
  const since = daysAgo(7);
  const [received, aiReplies, openFollowUps, exceptionCount, followUps, aiKey] = await Promise.all([
    Message.countDocuments({ userId, direction: "in", createdAt: { $gte: since } }),
    Message.countDocuments({ userId, handledBy: "ai", createdAt: { $gte: since } }),
    Message.countDocuments({ userId, handledBy: "needs-human", followUpDone: false }),
    Exception.countDocuments({ userId }),
    Message.find({ userId, handledBy: "needs-human", followUpDone: false }).sort({ createdAt: -1 }).limit(5).lean(),
    UserAIKey.findOne({ userId }, { status: 1, statusNote: 1 }).lean(),
  ]);

  return (
    <>
      <PageHeader title={`Welcome, ${user.name.split(" ")[0]}`} description="Your personal AI assistant at a glance." />

      {!aiKey || aiKey.status === "error" ? (
        <section className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-semibold">{!aiKey ? "Add your AI key to switch your assistant on" : "Your AI key has a problem"}</p>
          <p className="mt-1">
            {!aiKey
              ? "Your assistant needs your own Google Gemini or OpenAI key. Until then it sends no replies."
              : aiKey.statusNote || "The provider rejected your key. Messages aren't being answered."}
          </p>
          <Link href="/profile#ai-key" className="btn btn-primary mt-3">
            {!aiKey ? "Add my AI key" : "Fix my AI key"}
          </Link>
        </section>
      ) : null}

      {user.role === "admin" ? <PendingApprovals /> : null}

      <section className="card mb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-navy-900">My assistant</h2>
            <p className="text-sm text-slate-600">
              {!globalAi
                ? "An administrator has paused AI replies for everyone. Your own setting is kept for when it's switched back on."
                : user.aiEnabled
                  ? "Replying automatically to your incoming messages."
                  : "Paused. Incoming messages won't get an automatic reply."}
            </p>
          </div>
          <AiToggle enabled={user.aiEnabled} action={setMyAiAction} onLabel="Resume assistant" offLabel="Pause assistant" />
        </div>
      </section>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Received" value={received} hint="Last 7 days" />
        <Stat label="AI replies" value={aiReplies} hint="Last 7 days" />
        <Stat label="Needs follow-up" value={openFollowUps} hint="Open items" />
        <Stat label="Exceptions" value={exceptionCount} hint="Contacts never auto-replied" />
      </div>

      <section className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold text-navy-900">Needs your follow-up</h2>
          <Link href="/messages?filter=needs-human" className="text-sm font-medium text-navy-700 hover:underline">
            View all
          </Link>
        </div>
        {followUps.length === 0 ? (
          <EmptyState>Nothing waiting for you.</EmptyState>
        ) : (
          <ul className="divide-y divide-navy-50">
            {followUps.map((m) => (
              <li key={String(m._id)} className="py-3">
                <p className="text-xs text-slate-500">
                  {CHANNEL_LABELS[m.channel]} · {m.fromName || m.from} · {formatDateTime(m.createdAt)}
                </p>
                <p className="mt-1 line-clamp-2 text-sm">{m.text}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mt-6 text-sm text-slate-600">
        New here? Fill in <Link href="/profile" className="font-medium text-navy-700 underline">your profile</Link>, add your{" "}
        <Link href="/exceptions" className="font-medium text-navy-700 underline">exception list</Link>, then try{" "}
        <Link href="/test" className="font-medium text-navy-700 underline">Test my assistant</Link>.
      </p>
    </>
  );
}
