import "server-only";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { ApiError, FinishReason, GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { geminiEnv, openaiEnv } from "../env";

// One function per AI provider. Each takes the same instructions and message
// and returns the structured { reply, confident } answer, or why it failed.

export const ReplySchema = z.object({
  reply: z.string(),
  confident: z.boolean(),
});
export type ReplyOutput = z.infer<typeof ReplySchema>;

export type ProviderResult = { ok: true; output: ReplyOutput } | { ok: false; reason: string };

type Request = { instructions: string; input: string };

// --- OpenAI ------------------------------------------------------------------

let openaiClient: OpenAI | undefined;

export async function askOpenAI({ instructions, input }: Request): Promise<ProviderResult> {
  const { OPENAI_API_KEY, OPENAI_MODEL, OPENAI_REASONING_EFFORT } = openaiEnv();
  openaiClient ??= new OpenAI({ apiKey: OPENAI_API_KEY });
  try {
    const response = await openaiClient.responses.parse({
      model: OPENAI_MODEL,
      instructions,
      input,
      text: { format: zodTextFormat(ReplySchema, "assistant_reply") },
      max_output_tokens: 4000,
      // Don't keep customer conversations on OpenAI's side.
      store: false,
      // All replies share the same long prefix (rules + knowledge) → better cache hits.
      prompt_cache_key: "staff-assistant-reply",
      ...(OPENAI_REASONING_EFFORT ? { reasoning: { effort: OPENAI_REASONING_EFFORT } } : {}),
    });

    if (response.status === "incomplete") {
      return { ok: false, reason: `The answer was cut off (${response.incomplete_details?.reason ?? "incomplete"}).` };
    }
    const refused = response.output.some((item) => item.type === "message" && item.content.some((c) => c.type === "refusal"));
    if (refused) return { ok: false, reason: "The model declined to answer." };
    if (!response.output_parsed) return { ok: false, reason: "The answer could not be read." };
    return { ok: true, output: response.output_parsed };
  } catch (err) {
    if (err instanceof OpenAI.APIError) {
      console.error(`OpenAI API error ${err.status}:`, err.message);
      return { ok: false, reason: `OpenAI API error (${err.status ?? "network"}): ${err.message}` };
    }
    throw err;
  }
}

// --- Google Gemini -----------------------------------------------------------

/** Gemini errors arrive as a JSON string; keep just the human-readable message. */
function readableGeminiError(raw: string): string {
  try {
    const msg = (JSON.parse(raw) as { error?: { message?: string } }).error?.message;
    if (msg) return msg;
  } catch {
    // not JSON
  }
  return raw.slice(0, 300);
}

let geminiClient: GoogleGenAI | undefined;
const replyJsonSchema = z.toJSONSchema(ReplySchema);

// "Busy" / temporary errors worth retrying: rate limit, overload, server error.
const RETRYABLE = new Set([429, 500, 503]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Asks the main model; if Google says it's busy, waits and retries once,
 * then tries the backup models (GEMINI_FALLBACK_MODELS) in order.
 */
export async function askGemini(request: Request): Promise<ProviderResult> {
  const { GEMINI_API_KEY, GEMINI_MODEL, GEMINI_FALLBACK_MODELS } = geminiEnv();
  geminiClient ??= new GoogleGenAI({ apiKey: GEMINI_API_KEY });

  const attempts = [GEMINI_MODEL, GEMINI_MODEL, ...GEMINI_FALLBACK_MODELS.filter((m) => m !== GEMINI_MODEL)];
  let last: ProviderResult = { ok: false, reason: "Gemini didn't answer." };
  for (let i = 0; i < attempts.length; i++) {
    if (i === 1) await sleep(1500); // short pause before retrying the main model
    const result = await askGeminiModel(geminiClient, attempts[i], request);
    if (result.ok || !result.retryable) return result;
    console.warn(`Gemini ${attempts[i]} busy (attempt ${i + 1}/${attempts.length}): ${result.reason}`);
    last = result;
  }
  return last;
}

async function askGeminiModel(
  client: GoogleGenAI,
  model: string,
  { instructions, input }: Request,
): Promise<ProviderResult & { retryable?: boolean }> {
  try {
    const response = await client.models.generateContent({
      model,
      contents: input,
      config: {
        systemInstruction: instructions,
        responseMimeType: "application/json",
        responseJsonSchema: replyJsonSchema,
        maxOutputTokens: 4000,
      },
    });

    if (response.promptFeedback?.blockReason) {
      return { ok: false, reason: `Gemini blocked the message (${response.promptFeedback.blockReason}).` };
    }
    const finish = response.candidates?.[0]?.finishReason;
    if (finish === FinishReason.MAX_TOKENS) return { ok: false, reason: "The answer was cut off." };
    if (finish && finish !== FinishReason.STOP) return { ok: false, reason: `Gemini stopped early (${finish}).` };

    const text = response.text;
    if (!text) return { ok: false, reason: "Gemini returned an empty answer." };
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, reason: "The answer could not be read." };
    }
    const parsed = ReplySchema.safeParse(json);
    return parsed.success ? { ok: true, output: parsed.data } : { ok: false, reason: "The answer had the wrong format." };
  } catch (err) {
    if (err instanceof ApiError) {
      const retryable = RETRYABLE.has(err.status);
      if (!retryable) console.error(`Gemini API error ${err.status} (${model}):`, err.message);
      return { ok: false, retryable, reason: `Gemini API error (${err.status}, ${model}): ${readableGeminiError(err.message)}` };
    }
    throw err;
  }
}
