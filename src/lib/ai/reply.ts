import "server-only";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { hasOpenAIKey, openaiEnv } from "../env";
import { buildInstructions, buildUserMessage, type HistoryEntry, type KnowledgeEntry, type StaffContext } from "./prompt";
import type { Channel } from "../constants";

const ReplySchema = z.object({
  reply: z.string(),
  confident: z.boolean(),
});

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
};

let client: OpenAI | undefined;
function openai(): OpenAI {
  return (client ??= new OpenAI({ apiKey: openaiEnv().OPENAI_API_KEY }));
}

export async function generateReply(args: {
  knowledge: KnowledgeEntry[];
  staff: StaffContext;
  channel: Channel;
  senderId: string;
  senderName: string;
  history: HistoryEntry[];
  text: string;
}): Promise<GeneratedReply> {
  const fallback = (reason: string): GeneratedReply => ({
    reply: holdingReply(args.text),
    handledBy: "needs-human",
    reason,
  });

  if (!hasOpenAIKey()) return fallback("The OpenAI API key (OPENAI_API_KEY) isn't set up yet.");

  try {
    const { OPENAI_MODEL, OPENAI_REASONING_EFFORT } = openaiEnv();
    const response = await openai().responses.parse({
      model: OPENAI_MODEL,
      instructions: buildInstructions(args.knowledge, args.staff),
      input: buildUserMessage({
        channel: args.channel,
        senderId: args.senderId,
        senderName: args.senderName,
        staffName: args.staff.name,
        history: args.history,
        text: args.text,
      }),
      text: { format: zodTextFormat(ReplySchema, "assistant_reply") },
      max_output_tokens: 4000,
      // Don't keep customer conversations on OpenAI's side.
      store: false,
      // All replies share the same long prefix (rules + knowledge) → better cache hits.
      prompt_cache_key: "staff-assistant-reply",
      ...(OPENAI_REASONING_EFFORT ? { reasoning: { effort: OPENAI_REASONING_EFFORT } } : {}),
    });

    if (response.status === "incomplete") {
      return fallback(`The model's answer was cut off (${response.incomplete_details?.reason ?? "incomplete"}).`);
    }

    const refused = response.output.some(
      (item) => item.type === "message" && item.content.some((c) => c.type === "refusal"),
    );
    if (refused) return fallback("The model declined to answer.");

    const out = response.output_parsed;
    if (!out) return fallback("The model's answer could not be read.");
    if (!out.confident) return fallback("The assistant wasn't sure, so it asked for a human.");
    const reply = out.reply.trim();
    if (!reply) return fallback("The model returned an empty reply.");

    return { reply, handledBy: "ai" };
  } catch (err) {
    if (err instanceof OpenAI.APIError) {
      console.error(`OpenAI API error ${err.status}:`, err.message);
      return fallback(`OpenAI API error (${err.status ?? "network"}): ${err.message}`);
    }
    console.error("generateReply failed", err);
    return fallback("Unexpected error while generating the reply.");
  }
}
