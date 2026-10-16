import Link from "next/link";
import { connectTelegramBotAction } from "@/actions/telegram";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ChoiceLinks, Step, Steps } from "@/components/setup-layout";

/** Admin view while no company bot exists: create a new bot or connect an existing one. */
export function BotSetup({ mode, returnTo = "/connections/telegram" }: { mode?: string; returnTo?: string }) {
  const base = returnTo;

  if (mode === "new") {
    return (
      <>
        <h2 className="text-2xl font-bold text-navy-900">Create a new bot</h2>
        <p className="mt-1 mb-6 text-sm text-slate-600">Takes about 2 minutes in Telegram, on your phone or computer.</p>
        <Steps>
          <Step title="Open @BotFather">
            <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer" className="font-medium text-navy-700 underline">
              t.me/BotFather
            </a>{" "}
            is Telegram&apos;s official tool for creating bots.
          </Step>
          <Step title="Send /newbot">
            Choose a display name (e.g. <em>TradeEthiopia Assistant</em>) and a username ending in <code>bot</code> (e.g.{" "}
            <code>TradeEthiopiaAssistantBot</code>).
          </Step>
          <Step title="Copy the token">BotFather replies with a token like <code>123456789:AAH…</code>. Keep it private.</Step>
          <Step title="Turn on Business Mode">
            Send <code>/mybots</code> → choose your bot → <strong>Bot Settings</strong> → <strong>Business Mode</strong> →{" "}
            <strong>Turn on</strong>. Staff can&apos;t add the bot without this.
          </Step>
          <Step title="Optional: add a description and the company logo">
            <code>/setdescription</code> and <code>/setuserpic</code> in @BotFather.
          </Step>
        </Steps>
        <div className="mt-8 flex flex-wrap items-center gap-6">
          <Link href={`${base}?mode=existing`} className="btn btn-primary">
            I have my token. Connect it
          </Link>
          <Link href={base} className="text-sm font-semibold text-navy-700 hover:underline">
            Cancel
          </Link>
        </div>
      </>
    );
  }

  if (mode === "existing") {
    return (
      <>
        <h2 className="text-2xl font-bold text-navy-900">Connect an existing bot</h2>
        <p className="mt-1 mb-6 text-sm text-slate-600">
          Paste the token from @BotFather. It&apos;s checked with Telegram, stored encrypted, and never shown again.
        </p>
        <ActionForm action={connectTelegramBotAction} className="max-w-xl space-y-4">
          <input type="hidden" name="returnTo" value={returnTo} />
          <div>
            <label htmlFor="token" className="label">Bot token</label>
            <input
              id="token"
              name="token"
              type="password"
              required
              autoComplete="off"
              spellCheck={false}
              className="input font-mono"
              placeholder="123456789:AAH…"
            />
            <p className="hint">
              Lost it? In @BotFather send <code>/mybots</code> → your bot → <strong>API Token</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <SubmitButton pendingText="Checking with Telegram…">Connect bot</SubmitButton>
            <Link href={`${base}?mode=new`} className="text-sm font-semibold text-navy-700 hover:underline">
              I don&apos;t have a bot yet
            </Link>
          </div>
        </ActionForm>
      </>
    );
  }

  return (
    <>
      <h2 className="text-2xl font-bold text-navy-900">Connect Telegram Bot</h2>
      <p className="mt-1 mb-6 text-sm text-slate-600">Get started by creating a new bot or connecting an existing bot.</p>
      <ChoiceLinks
        primary={{ label: "Create a new bot", href: `${base}?mode=new` }}
        secondary={{ label: "Connect an existing bot", href: `${base}?mode=existing` }}
      />
      <p className="mt-10 rounded-lg bg-navy-50 p-4 text-sm text-slate-700">
        The company uses <strong>one bot</strong>. Each staff member then links it to their own Telegram account through{" "}
        <strong>Telegram Business</strong>, so replies come from their own chats.
      </p>
    </>
  );
}
