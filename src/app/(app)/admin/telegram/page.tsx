import Link from "next/link";
import { requireAdmin } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { getMe, getTelegramConfig, getWebhookInfo, WEBHOOK_PATH, ALLOWED_UPDATES } from "@/lib/telegram/api";
import type { TgUser, TgWebhookInfo } from "@/lib/telegram/types";
import { disconnectTelegramBotAction, registerTelegramWebhookAction } from "@/actions/telegram";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, EmptyState, PageHeader, formatDateTime } from "@/components/ui";
import { ChannelConnection, externalIdsOf } from "@/models/ChannelConnection";
import { User } from "@/models/User";
import { BotSetup } from "../../connections/telegram/bot-setup";
import { BotConnectedBanner } from "../../connections/telegram/bot-banner";
import { StaffBots } from "./staff-bots";

const STATUS_BADGE = {
  active: <Badge color="green">Connected</Badge>,
  error: <Badge color="red">Can&apos;t reply</Badge>,
  pending: <Badge color="gold">Setting up</Badge>,
  disconnected: <Badge>Disconnected</Badge>,
} as const;

export default async function TelegramAdminPage({ searchParams }: PageProps<"/admin/telegram">) {
  await requireAdmin();
  const sp = await searchParams;
  const config = await getTelegramConfig();

  if (!config) {
    return (
      <>
        <PageHeader title="Telegram" description="Staff connect their own bots. The company bot is optional and for admins." />
        <StaffBots />
        <h2 className="mb-3 font-semibold text-navy-900">Company bot</h2>
        <EmptyState>
          No company bot yet.{" "}
          <Link href="/connections/telegram" className="font-medium text-navy-700 underline">
            Connect one
          </Link>
          .
        </EmptyState>
      </>
    );
  }

  let bot: TgUser | null = null;
  let webhook: TgWebhookInfo | null = null;
  let apiError = "";
  try {
    [bot, webhook] = await Promise.all([getMe(), getWebhookInfo()]);
  } catch (err) {
    apiError = err instanceof Error ? err.message : "Could not reach Telegram.";
  }

  await connectDB();
  const connections = await ChannelConnection.find({ channel: "telegram", "externalIds.kind": { $ne: "own" } }).sort({ updatedAt: -1 }).lean();
  const users = await User.find({ _id: { $in: connections.map((c) => c.userId) } }, { name: 1 }).lean();
  const nameOf = new Map(users.map((u) => [String(u._id), u.name]));
  const webhookOk = webhook?.url.endsWith(WEBHOOK_PATH) && ALLOWED_UPDATES.every((u) => webhook?.allowed_updates?.includes(u) ?? true);

  return (
    <>
      <PageHeader title="Telegram" description="Staff connect their own bots. The company bot is for admins (Telegram Business)." />
      <BotConnectedBanner searchParams={sp} />

      <StaffBots />

      <h2 className="mb-3 font-semibold text-navy-900">Company bot</h2>

      <section className="card mb-6 space-y-4">
        {apiError ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{apiError}. The token may have been revoked; replace it below.</p>
        ) : (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Bot</dt>
              <dd className="font-medium">
                {bot?.first_name} (@{bot?.username})
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Webhook</dt>
              <dd className="flex flex-wrap items-center gap-2 font-medium">
                {webhookOk ? <Badge color="green">Registered</Badge> : <Badge color="red">Not registered</Badge>}
                <span className="font-mono text-xs break-all">{webhook?.url || "—"}</span>
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Waiting updates</dt>
              <dd className="font-medium">{webhook?.pending_update_count ?? 0}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Settings stored in</dt>
              <dd className="font-medium">{config.source === "dashboard" ? "Dashboard (encrypted)" : "Environment variables"}</dd>
            </div>
            {webhook?.last_error_message ? (
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Last delivery error</dt>
                <dd className="text-red-700">
                  {webhook.last_error_message}
                  {webhook.last_error_date ? ` (${formatDateTime(new Date(webhook.last_error_date * 1000))})` : ""}
                </dd>
              </div>
            ) : null}
          </dl>
        )}

        <ActionForm action={registerTelegramWebhookAction}>
          <p className="mb-3 text-sm text-slate-600">
            Register (or re-register) the webhook after every change of domain. It points Telegram at this site&apos;s <code>{WEBHOOK_PATH}</code>.
          </p>
          <SubmitButton pendingText="Registering…">Register webhook</SubmitButton>
        </ActionForm>
      </section>

      <h2 className="mb-3 font-semibold text-navy-900">Accounts linked to the company bot (Telegram Business)</h2>
      {connections.length === 0 ? (
        <EmptyState>No one has connected Telegram yet.</EmptyState>
      ) : (
        <div className="card mb-6 overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr><th>Staff member</th><th>Telegram</th><th>Status</th><th>Updated</th></tr>
            </thead>
            <tbody>
              {connections.map((c) => {
                const ext = externalIdsOf(c);
                return (
                  <tr key={String(c._id)}>
                    <td className="font-medium">{nameOf.get(String(c.userId)) ?? "Unknown"}</td>
                    <td className="text-xs">{ext.telegramUsername ? `@${ext.telegramUsername}` : ext.telegramUserId || "—"}</td>
                    <td>{STATUS_BADGE[c.status]}</td>
                    <td className="text-xs whitespace-nowrap text-slate-500">{formatDateTime(c.updatedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <section className="card mb-6">
        <details>
          <summary className="cursor-pointer font-semibold text-navy-900">Replace bot token</summary>
          <p className="mt-2 mb-4 text-sm text-slate-600">
            Use this if the token was revoked in @BotFather or you want to switch to another bot. With a different bot, staff must add the new bot
            in Telegram Business again.
          </p>
          <BotSetup mode="existing" returnTo="/admin/telegram" />
        </details>
      </section>

      {config.source === "dashboard" ? (
        <section className="card">
          <h2 className="mb-1 font-semibold text-navy-900">Remove bot</h2>
          <p className="mb-4 text-sm text-slate-600">Stops all Telegram replies and disconnects every staff member.</p>
          <ActionForm action={disconnectTelegramBotAction} confirm="Remove the company bot? Telegram replies stop for everyone.">
            <SubmitButton className="btn btn-danger" pendingText="Removing…">Remove bot</SubmitButton>
          </ActionForm>
        </section>
      ) : null}
    </>
  );
}
