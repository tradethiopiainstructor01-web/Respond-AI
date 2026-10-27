import { Types } from "mongoose";
import { requireUser } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { appUrl } from "@/lib/app-url";
import { CALLBACK_PATH, googleConfig } from "@/lib/google/oauth";
import { GMAIL_RESOURCES } from "@/lib/channel-resources";
import { disconnectGmailAction } from "@/actions/gmail";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { SetupLayout, Step, Steps } from "@/components/setup-layout";
import { Badge, formatDateTime } from "@/components/ui";
import { ChannelConnection, externalIdsOf } from "@/models/ChannelConnection";

const ERRORS: Record<string, string> = {
  "not-configured": "Google sign-in isn't set up for the company yet. An admin needs to add the Google client ID and secret (steps below).",
  denied: "You cancelled the Google sign-in. Nothing was connected.",
  state: "The sign-in took too long or was opened in another browser. Please try again.",
  scopes: "Please allow all requested Gmail permissions (tick every box on Google's screen) and try again.",
  "no-refresh": "Google didn't give a lasting permission. Please try again.",
  google: "Google sign-in failed. Please try again.",
};

export default async function GmailPage({ searchParams }: PageProps<"/connections/gmail">) {
  const user = await requireUser();
  const sp = await searchParams;
  const configured = Boolean(googleConfig());
  const callbackUrl = `${await appUrl()}${CALLBACK_PATH}`;

  await connectDB();
  const conn = await ChannelConnection.findOne({ userId: new Types.ObjectId(user.id), channel: "email", "externalIds.provider": "gmail" }).lean();
  const ext = externalIdsOf(conn);
  const error = typeof sp.error === "string" ? (ERRORS[sp.error] ?? ERRORS.google) : null;

  return (
    <SetupLayout
      icon="gmail"
      name="Gmail"
      description="Your assistant reads new emails in your Gmail Primary tab and writes a reply as a draft in the same thread. You check it and press Send."
      resources={GMAIL_RESOURCES}
      backLabel="App Catalog"
    >
      {sp.connected ? <p className="mb-6 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Gmail connected ✅ New emails from now on get a reply draft within about a minute.</p> : null}
      {error ? <p className="mb-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}

      {conn ? (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold text-navy-900">Your Gmail</h2>
            {conn.status === "active" ? <Badge color="green">Connected</Badge> : <Badge color="red">Needs reconnecting</Badge>}
          </div>
          <p className="mb-4 font-mono text-sm text-slate-700">{ext.email}</p>
          {conn.statusNote ? <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{conn.statusNote}</p> : null}
          <p className="mb-6 text-sm text-slate-500">
            Connected {formatDateTime(conn.createdAt)}
            {ext.lastCheckedAt ? ` · last checked ${formatDateTime(new Date(Number(ext.lastCheckedAt) * 1000))}` : ""}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <a href="/api/google/connect" className={`btn ${conn.status === "active" ? "btn-ghost" : "btn-primary"}`}>
              Reconnect with Google
            </a>
            <ActionForm action={disconnectGmailAction} confirm="Disconnect Gmail? Your assistant will stop drafting email replies.">
              <SubmitButton className="btn btn-danger" pendingText="Disconnecting…">Disconnect Gmail</SubmitButton>
            </ActionForm>
          </div>
        </>
      ) : (
        <>
          <h2 className="text-2xl font-bold text-navy-900">Connect your Gmail</h2>
          <p className="mt-1 mb-6 text-sm text-slate-600">Works with @gmail.com and company addresses on Google. You&apos;ll be asked to allow two things:</p>
          <ul className="mb-6 list-disc space-y-1 pl-5 text-sm text-slate-700">
            <li><strong>Read your emails</strong>, so the assistant can see new messages in your Primary tab</li>
            <li><strong>Create drafts</strong>, so it can prepare replies. It never sends anything itself.</li>
          </ul>
          {configured ? (
            <a href="/api/google/connect" className="btn btn-primary">Sign in with Google</a>
          ) : (
            <p className="rounded-lg bg-gold-100 px-3 py-2 text-sm text-navy-900">Google sign-in isn&apos;t set up yet. Please ask an administrator.</p>
          )}
        </>
      )}

      <div className="mt-8 rounded-lg bg-navy-50 p-4 text-sm text-slate-700">
        <p className="mb-1 font-semibold text-navy-900">Good to know</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Only <strong>new</strong> emails in the <strong>Primary</strong> tab, from the moment you connect. Old emails are never answered.</li>
          <li>Newsletters, promotions, no-reply senders and automatic replies are skipped.</li>
          <li>Replies are saved as <strong>drafts</strong> in Gmail, in the same thread. Nothing is sent until you press Send.</li>
          <li>People on your exception list never get a draft.</li>
          <li>While the app is in Google&apos;s testing mode, the connection expires after 7 days: just press “Reconnect with Google”.</li>
        </ul>
      </div>

      {user.role === "admin" ? (
        <details className="mt-8 rounded-lg border border-navy-100 bg-white p-4 text-sm" open={!configured}>
          <summary className="cursor-pointer font-semibold text-navy-900">Admin: set up Google sign-in (once)</summary>
          <div className="mt-4">
            <Steps>
              <Step title="Create a Google Cloud project">
                <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener noreferrer" className="text-navy-700 underline">console.cloud.google.com</a>{" "}
                → New project, e.g. <em>TradeEthiopia Assistant</em>.
              </Step>
              <Step title="Turn on the Gmail API">APIs &amp; Services → Library → search <strong>Gmail API</strong> → Enable.</Step>
              <Step title="Set up the consent screen">
                Google Auth Platform → <strong>Branding</strong>: app name and support email. <strong>Audience</strong>: External, and add every staff Gmail
                address under <strong>Test users</strong>. <strong>Data access</strong>: add the scopes <code>gmail.readonly</code> and <code>gmail.compose</code>.
              </Step>
              <Step title="Create the sign-in client">
                <strong>Clients</strong> → Create client → <em>Web application</em> → Authorized redirect URI:
                <code className="mt-1 block rounded bg-navy-50 px-2 py-1 break-all">{callbackUrl}</code>
              </Step>
              <Step title="Add the keys to the server">
                Copy the <strong>Client ID</strong> and <strong>Client secret</strong> into Railway → Variables as <code>GOOGLE_CLIENT_ID</code> and{" "}
                <code>GOOGLE_CLIENT_SECRET</code>, then redeploy.
              </Step>
              <Step title="Later: make connections permanent">
                Audience → <strong>Publish app</strong> and complete Google&apos;s verification for Gmail permissions. Until then only test users can connect,
                and connections expire every 7 days.
              </Step>
            </Steps>
          </div>
        </details>
      ) : null}
    </SetupLayout>
  );
}
