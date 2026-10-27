import "server-only";
import { providerLabel } from "../env";
import { getUserAIKey, setUserAIKeyStatus } from "./user-key";
import { buildInstructions, buildUserMessage, isNewConversation, type HistoryEntry, type KnowledgeEntry, type StaffContext } from "./prompt";
import { askGemini, askOpenAI } from "./providers";
import type { Channel } from "../constants";

const HOLDING_REPLY = {
  en: "Thank you for your message. Let me confirm and get back to you shortly.",
  am: "ስለ መልእክትዎ እናመሰግናለን። አረጋግጬ በቅርቡ እመልስልዎታለሁ።",
};

const ETHIOPIC = /[ሀ-፿]/;

/** Fixed, safe holding text. Only used when the AI's own "let me check" reply looks unsafe. */
export function holdingReply(incomingText: string): string {
  return ETHIOPIC.test(incomingText) ? HOLDING_REPLY.am : HOLDING_REPLY.en;
}

// An unsure reply must not contain figures: prices, dates, times, quantities.
const FIGURES = /[0-9፩-፼]|\b(birr|etb|usd|dollars?|percent)\b|[$€£%]|ብር/i;

export type GeneratedReply = {
  /**
   * The text to send, or null when nothing should be sent
   * (the AI was unavailable; the message is only flagged for follow-up).
   */
  reply: string | null;
  handledBy: "ai" | "needs-human";
  /** Why the message needs a human, for the dashboard and the test page. */
  reason?: string;
  /** Which AI provider was asked. */
  provider?: string;
};

export const NO_KEY_REASON = "You haven't added your AI key yet. Add it in My profile → My AI key to switch your assistant on.";

export async function generateReply(args: {
  /** Whose assistant is replying: their own AI key is used. */
  userId: string;
  knowledge: KnowledgeEntry[];
  staff: StaffContext;
  channel: Channel;
  senderId: string;
  senderName: string;
  history: HistoryEntry[];
  text: string;
}): Promise<GeneratedReply> {
  // Each person replies with their own AI key; without one, nothing is sent.
  const key = await getUserAIKey(args.userId);
  if (!key) return { reply: null, handledBy: "needs-human", reason: NO_KEY_REASON };

  const label = providerLabel(key.provider);
  // AI unavailable → send nothing, just flag it for the staff member.
  const noReply = (reason: string): GeneratedReply => ({ reply: null, handledBy: "needs-human", reason, provider: label });

  try {
    const request = {
      apiKey: key.apiKey,
      instructions: buildInstructions(args.knowledge, args.staff),
      input: buildUserMessage({
        channel: args.channel,
        senderId: args.senderId,
        senderName: args.senderName,
        staffName: args.staff.name,
        history: args.history,
        text: args.text,
        newConversation: isNewConversation(args.history),
      }),
    };
    const result = key.provider === "gemini" ? await askGemini(request) : await askOpenAI(request);
    if (!result.ok) {
      if (result.keyProblem) await setUserAIKeyStatus(args.userId, "error", result.reason);
      return noReply(result.keyProblem ? `Your AI key has a problem. ${result.reason}` : result.reason);
    }
    if (key.status === "error") await setUserAIKeyStatus(args.userId, "ok");

    const reply = result.output.reply.trim();
    if (result.output.confident) {
      return reply ? { reply, handledBy: "ai", provider: label } : noReply("The AI returned an empty reply.");
    }

    // Not sure: send the AI's own "let me check" reply, unless it slipped in figures.
    const safe = reply && !FIGURES.test(reply);
    return {
      reply: safe ? reply : holdingReply(args.text),
      handledBy: "needs-human",
      reason: safe
        ? "The assistant wasn't sure, so it said it would check and flagged this for you."
        : "The assistant wasn't sure; its reply contained figures, so a standard holding message was used instead.",
      provider: label,
    };
  } catch (err) {
    console.error("generateReply failed", err);
    return noReply("Unexpected error while generating the reply.");
  }
}
