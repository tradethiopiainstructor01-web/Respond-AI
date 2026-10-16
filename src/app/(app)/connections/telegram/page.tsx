import Link from "next/link";
import { Types } from "mongoose";
import { requireUser } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { getTelegramConfig } from "@/lib/telegram/api";
import { TELEGRAM_RESOURCES } from "@/lib/channel-resources";
import { disconnectTelegramAction } from "@/actions/telegram";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge } from "@/components/ui";
import { SetupLayout } from "@/components/setup-layout";
import { ChannelConnection, externalIdsOf } from "@/models/ChannelConnection";
import { TelegramLinkButton } from "./telegram-link";
import { BotSetup } from "./bot-setup";
import { BotConnectedBanner } from "./bot-banner";

type Stage = "not-linked" | "linked" | "active" | "error";

export default async function TelegramConnectionPage({ searchParams }: PageProps<"/connections/telegram">) {
  const user = await requireUser();
  const config = await getTelegramConfig();
  const sp = await searchParams;
  const mode = typeof sp.mode === "string" ? sp.mode : undefined;

  return (
    <SetupLayout
      icon="telegram"
      name="Telegram"
      description="Your personal assistant on Telegram: when someone messages you privately, it replies for you from your own account. It never posts in groups or channels."
      resources={TELEGRAM_RESOURCES}
      backLabel="App Catalog"
    >
      <BotConnectedBanner searchParams={sp} />
      {!config ? (
        user.role === "admin" ? (
          <BotSetup mode={mode} />
        ) : (
          <>
            <h2 className="text-2xl font-bold text-navy-900">Not set up yet</h2>
            <p className="mt-2 text-sm text-slate-600">
              An administrator needs to connect the company Telegram bot first. You&apos;ll be able to connect your account here afterwards.
            </p>
          </>
        )
      ) : (
        <PersonalConnection userId={user.id} botUsername={config.username} isAdmin={user.role === "admin"} />
      )}
    </SetupLayout>
  );
}

async function PersonalConnection({ userId, botUsername, isAdmin }: { userId: string; botUsername: string; isAdmin: boolean }) {
  await connectDB();
  const conn = await ChannelConnection.findOne({ userId: new Types.ObjectId(userId), channel: "telegram" }).lean();
  const ext = externalIdsOf(conn);
  const stage: Stage =
    conn?.status === "active" ? "active" : conn?.status === "error" ? "error" : ext.telegramUserId ? "linked" : "not-linked";

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-bold text-navy-900">Connect your Telegram</h2>
        {stage === "active" ? (
          <Badge color="green">Connected</Badge>
        ) : stage === "error" ? (
          <Badge color="red">Needs attention</Badge>
        ) : stage === "linked" ? (
          <Badge color="gold">Step 2 of 2</Badge>
        ) : (
          <Badge>Not connected</Badge>
        )}
        {ext.telegramUsername ? <span className="text-sm text-slate-500">@{ext.telegramUsername}</span> : null}
      </div>
      <p className="mb-4 text-sm text-slate-600">
        Two steps, using the company bot <strong className="font-mono">@{botUsername}</strong>. Requires Telegram Premium.
      </p>
      <div className="mb-6 grid gap-2 rounded-lg border border-navy-100 bg-white p-4 text-sm sm:grid-cols-2">
        <p>
          <span className="font-semibold text-emerald-700">✓ Replies to:</span> people who message you privately (1-to-1 chats), from your own
          account
        </p>
        <p>
          <span className="font-semibold text-red-700">✗ Never:</span> groups, channels, other bots, or anyone on your exception list
        </p>
      </div>

      {conn?.statusNote ? <p className="mb-6 rounded-lg bg-gold-100 px-3 py-2 text-sm text-navy-900">{conn.statusNote}</p> : null}

      <ol className="mb-8 space-y-6 text-sm">
        <li className="flex gap-3">
          <StepNumber done={stage !== "not-linked"}>1</StepNumber>
          <div className="flex-1">
            <p className="font-semibold text-navy-900">Link your Telegram account</p>
            <p className="mb-3 text-slate-600">
              Get a personal one-time link, open it in Telegram and press <strong>Start</strong>. The bot will confirm.
            </p>
            <TelegramLinkButton label={stage === "not-linked" ? "Get my link" : "Get a new link"} />
          </div>
        </li>
        <li className="flex gap-3">
          <StepNumber done={stage === "active"}>2</StepNumber>
          <div className="flex-1">
            <p className="font-semibold text-navy-900">Add the bot in Telegram Business</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-600">
              <li>Telegram → <strong>Settings</strong> → <strong>Telegram Business</strong> → <strong>Chatbots</strong></li>
              <li>Enter <strong className="font-mono">@{botUsername}</strong> and add it</li>
              <li>Choose which chats it may answer. “All 1-to-1 chats except…” is a good choice.</li>
              <li>Make sure it is allowed to <strong>reply to messages</strong></li>
            </ol>
            <p className="mt-2 text-slate-600">The bot sends you a message when the connection is active.</p>
          </div>
        </li>
      </ol>

      <div className="rounded-lg bg-navy-50 p-4 text-sm text-slate-700">
        <p className="mb-1 font-semibold text-navy-900">Good to know</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>The assistant only answers private 1-to-1 chats, never groups or channels.</li>
          <li>
            Add people it must never answer (e.g. the CEO) to your{" "}
            <Link href="/exceptions" className="font-medium text-navy-700 underline">exception list</Link> using their Telegram
            @username or numeric user ID.
          </li>
          <li>To stop temporarily, pause your assistant on the dashboard. You don&apos;t need to disconnect.</li>
        </ul>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-4">
        {conn && stage !== "not-linked" ? (
          <ActionForm action={disconnectTelegramAction} confirm="Disconnect Telegram from your assistant?">
            <SubmitButton className="btn btn-danger" pendingText="Disconnecting…">Disconnect my Telegram</SubmitButton>
          </ActionForm>
        ) : null}
        {isAdmin ? (
          <Link href="/admin/telegram" className="text-sm font-semibold text-navy-700 hover:underline">
            Company bot settings →
          </Link>
        ) : null}
      </div>
    </>
  );
}

function StepNumber({ done, children }: { done: boolean; children: React.ReactNode }) {
  return (
    <span
      className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
        done ? "bg-emerald-600 text-white" : "bg-navy-900 text-white"
      }`}
    >
      {done ? "✓" : children}
    </span>
  );
}
