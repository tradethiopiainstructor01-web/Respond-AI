import "server-only";
import { aiProvider, hasAIKey, providerLabel } from "../env";
import { buildInstructions, buildUserMessage, type HistoryEntry, type KnowledgeEntry, type StaffContext } from "./prompt";
import { askGemini, askOpenAI } from "./providers";
import type { Channel } from "../constants";

const HOLDING_REPLY = {
  en: "Thank you for your message. Let me confirm and get back to you shortly.",
  am: "ስለ መልእክትዎ እናመሰግናለን። አረጋግጬ በቅርቡ እመልስልዎታለሁ።",
};

const ETHIOPIC = /[ሀ-፿]/;

export function holdingReply(incomingText: string): string {
  return ETHIOPIC.test(incomingText) ? HOLDING_REPLY.am : HOLDING_REPLY.en;
}

export type GeneratedReply = {
  /** The text that should actually be sent. */
  reply: string;
  handledBy: "ai" | "needs-human";
  /** Why the holding reply was used, for logs and the test page. */
  reason?: string;
  /** Which AI provider was asked. */
  provider?: string;
};

export async function generateReply(args: {
  knowledge: KnowledgeEntry[];
  staff: StaffContext;
  channel: Channel;
  senderId: string;
  senderName: string;
  history: HistoryEntry[];
  text: string;
}): Promise<GeneratedReply> {
  const provider = aiProvider();
  const label = providerLabel(provider);
  const fallback = (reason: string): GeneratedReply => ({
    reply: holdingReply(args.text),
    handledBy: "needs-human",
    reason,
    provider: label,
  });

  if (!hasAIKey(provider)) {
    return fallback(`The ${label} API key (${provider === "gemini" ? "GEMINI_API_KEY" : "OPENAI_API_KEY"}) isn't set up yet.`);
  }

  try {
    const request = {
      instructions: buildInstructions(args.knowledge, args.staff),
      input: buildUserMessage({
        channel: args.channel,
        senderId: args.senderId,
        senderName: args.senderName,
        staffName: args.staff.name,
        history: args.history,
        text: args.text,
      }),
    };
    const result = provider === "gemini" ? await askGemini(request) : await askOpenAI(request);

    if (!result.ok) return fallback(result.reason);
    if (!result.output.confident) return fallback("The assistant wasn't sure, so it asked for a human.");
    const reply = result.output.reply.trim();
    if (!reply) return fallback("The model returned an empty reply.");
    return { reply, handledBy: "ai", provider: label };
  } catch (err) {
    console.error("generateReply failed", err);
    return fallback("Unexpected error while generating the reply.");
  }
}
