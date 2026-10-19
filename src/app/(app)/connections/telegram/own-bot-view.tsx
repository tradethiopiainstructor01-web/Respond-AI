import Link from "next/link";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { activateOwnBotAction, disconnectOwnBotAction } from "@/actions/own-bot";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge } from "@/components/ui";
import { ChannelConnection, externalIdsOf } from "@/models/ChannelConnection";
import { BotSetup } from "./bot-setup";
import { TelegramLinkButton } from "./telegram-link";

/** Staff view: connect and manage their own Telegram bot. */
export async function OwnBotView({ userId, mode }: { userId: string; mode?: string }) {
  await connectDB();
  const conn = await ChannelConnection.findOne({ userId: new Types.ObjectId(userId), channel: "telegram", "externalIds.kind": "own" }).lean();
  if (!conn) return <BotSetup mode={mode} variant="own" />;

  const ext = externalIdsOf(conn);
  const link = `https://t.me/${ext.botUsername}`;
  const live = conn.status === "active";
  const business = ext.businessStatus;

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-bold text-navy-900">Your bot</h2>
        {live ? <Badge color="green">Live</Badge> : <Badge color="gold">Not live yet</Badge>}
      </div>
      <p className="mb-6 text-sm text-slate-600">
        <strong>{ext.botName}</strong> <span className="font-mono">@{ext.botUsername}</span>
      </p>

      {conn.statusNote ? <p className="mb-4 rounded-lg bg-gold-100 px-3 py-2 text-sm text-navy-900">{conn.statusNote}</p> : null}
      {!live ? (
        <ActionForm action={activateOwnBotAction} className="mb-6">
          <SubmitButton pendingText="Activating…">Activate bot</SubmitButton>
        </ActionForm>
      ) : null}

      <section className="card mb-6">
        <h3 className="font-semibold text-navy-900">Share this link with customers</h3>
        <p className="mt-1 mb-3 text-sm text-slate-600">
          Anyone who opens it and writes to your bot gets replies from your assistant, using your knowledge, profile and exception list. No Telegram
          Premium needed.
        </p>
        <a href={link} target="_blank" rel="noopener noreferrer" className="font-mono text-base font-semibold break-all text-navy-700 underline">
          {link}
        </a>
        <p className="hint mt-2">Put it on your business card, email signature, website or social media.</p>
      </section>

      <section className="card mb-6">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h3 className="font-semibold text-navy-900">Optional: reply from your personal account</h3>
          {business === "active" ? (
            <Badge color="green">Business mode on</Badge>
          ) : business === "error" ? (
            <Badge color="red">Can&apos;t reply</Badge>
          ) : (
            <Badge>Off</Badge>
          )}
        </div>
        <p className="mb-4 text-sm text-slate-600">
          Needs <strong>Telegram Premium</strong>. The bot then also answers people who message <strong>you</strong> directly.
        </p>
        {ext.businessMode === "off" ? (
          <p className="mb-4 rounded-lg bg-navy-50 px-3 py-2 text-xs text-slate-700">
            First turn on Business Mode for your bot: @BotFather → <code>/mybots</code> → @{ext.botUsername} → Bot Settings → Business Mode → Turn on.
            Then reconnect the bot here.
          </p>
        ) : null}
        <ol className="space-y-4 text-sm">
          <li>
            <p className="font-medium text-navy-900">1. Link your Telegram account {ext.telegramUserId ? "✓" : ""}</p>
            <p className="mb-2 text-slate-600">Open the link with your own Telegram and press Start.</p>
            <TelegramLinkButton label={ext.telegramUserId ? "Get a new link" : "Get my link"} />
          </li>
          <li>
            <p className="font-medium text-navy-900">2. Add the bot in Telegram Business {business === "active" ? "✓" : ""}</p>
            <p className="text-slate-600">
              Telegram → Settings → Telegram Business → Chatbots → enter <span className="font-mono">@{ext.botUsername}</span> → allow it to reply to
              messages.
            </p>
          </li>
        </ol>
      </section>

      <div className="rounded-lg bg-navy-50 p-4 text-sm text-slate-700">
        <p className="mb-1 font-semibold text-navy-900">Good to know</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Private 1-to-1 chats only, never groups or channels.</li>
          <li>
            People on your <Link href="/exceptions" className="font-medium text-navy-700 underline">exception list</Link> never get an automatic reply.
          </li>
          <li>To stop temporarily, pause your assistant on the dashboard.</li>
        </ul>
      </div>

      <ActionForm action={disconnectOwnBotAction} confirm={`Disconnect @${ext.botUsername}? Customers who message it will no longer get replies.`} className="mt-6">
        <SubmitButton className="btn btn-danger" pendingText="Disconnecting…">Disconnect my bot</SubmitButton>
      </ActionForm>
    </>
  );
}
