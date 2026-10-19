type Note = { ok: boolean; text: string };

const COMPANY_NOTES: Record<string, Note> = {
  ok: { ok: true, text: "Telegram will now deliver messages to this app." },
  "not-https": {
    ok: false,
    text: "The webhook isn't registered yet because this address isn't HTTPS. Open the live site and press “Register webhook” under Admin → Telegram bot.",
  },
  failed: { ok: false, text: "The webhook couldn't be registered. Try “Register webhook” under Admin → Telegram bot." },
};

const OWN_NOTES: Record<string, Note> = {
  ok: { ok: true, text: "Your bot is live. Share its link below with customers." },
  "not-https": {
    ok: false,
    text: "Saved, but not live yet because this address isn't HTTPS. Open the app's live address and press “Activate bot”.",
  },
  failed: { ok: false, text: "Saved, but Telegram couldn't be reached. Press “Activate bot” to try again." },
};

/** Shown after a bot is connected (see connectTelegramBotAction / connectOwnBotAction). */
export function BotConnectedBanner({
  searchParams,
  variant = "company",
}: {
  searchParams: Record<string, string | string[] | undefined>;
  variant?: "company" | "own";
}) {
  if (searchParams.bot !== "connected") return null;
  const notes = variant === "own" ? OWN_NOTES : COMPANY_NOTES;
  const bot = typeof searchParams.username === "string" ? `@${searchParams.username}` : "The bot";
  const note = notes[String(searchParams.webhook)] ?? notes.failed;
  return (
    <div className={`mb-8 rounded-lg px-4 py-3 text-sm ${note.ok ? "bg-emerald-50 text-emerald-800" : "bg-gold-100 text-navy-900"}`}>
      <p className="font-semibold">{bot} is connected ✅</p>
      <p className="mt-1">{note.text}</p>
    </div>
  );
}
