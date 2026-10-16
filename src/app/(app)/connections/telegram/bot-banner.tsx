const WEBHOOK_NOTES: Record<string, { ok: boolean; text: string }> = {
  ok: { ok: true, text: "Telegram will now deliver messages to this app." },
  "not-https": {
    ok: false,
    text: "The webhook isn't registered yet because this address isn't HTTPS. Open the deployed (Vercel) site and press “Register webhook” under Admin → Telegram bot.",
  },
  failed: { ok: false, text: "The webhook couldn't be registered. Try “Register webhook” under Admin → Telegram bot." },
};

/** Shown after an admin connects the company bot (see connectTelegramBotAction). */
export function BotConnectedBanner({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  if (searchParams.bot !== "connected") return null;
  const bot = typeof searchParams.username === "string" ? `@${searchParams.username}` : "The bot";
  const note = WEBHOOK_NOTES[String(searchParams.webhook)] ?? WEBHOOK_NOTES.failed;
  return (
    <div className={`mb-8 rounded-lg px-4 py-3 text-sm ${note.ok ? "bg-emerald-50 text-emerald-800" : "bg-gold-100 text-navy-900"}`}>
      <p className="font-semibold">{bot} is connected ✅</p>
      <p className="mt-1">{note.text}</p>
    </div>
  );
}
