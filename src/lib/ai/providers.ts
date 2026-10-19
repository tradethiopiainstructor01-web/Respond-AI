import "server-only";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { ApiError, FinishReason, GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { geminiModels, openaiModels, type AIProvider } from "../env";

// One function per AI provider. Each takes the same instructions and message,
// plus the staff member's own API key, and returns the structured
// { reply, confident } answer, or why it failed.

export const ReplySchema = z.object({
  reply: z.string(),
  confident: z.boolean(),
});
export type ReplyOutput = z.infer<typeof ReplySchema>;

export type ProviderResult =
  | { ok: true; output: ReplyOutput }
  /** keyProblem: the key itself is the cause (invalid, no credit, quota used up). */
  | { ok: false; reason: string; keyProblem?: boolean };

type Request = { instructions: string; input: string; apiKey: string };

const QUOTA_WORDS = /quota|credit|billing|insufficient/i;

// Clients are cheap but not free to build; keep one per key.
const openaiClients = new Map<string, OpenAI>();
const geminiClients = new Map<string, GoogleGenAI>();
const openaiFor = (key: string) => openaiClients.get(key) ?? openaiClients.set(key, new OpenAI({ apiKey: key })).get(key)!;
const geminiFor = (key: string) => geminiClients.get(key) ?? geminiClients.set(key, new GoogleGenAI({ apiKey: key })).get(key)!;

// --- OpenAI ------------------------------------------------------------------

export async function askOpenAI({ instructions, input, apiKey }: Request): Promise<ProviderResult> {
  const { OPENAI_MODEL, OPENAI_REASONING_EFFORT } = openaiModels();
  try {
    const response = await openaiFor(apiKey).responses.parse({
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
      const keyProblem = err.status === 401 || err.status === 403 || (err.status === 429 && QUOTA_WORDS.test(err.message));
      return { ok: false, keyProblem, reason: `OpenAI API error (${err.status ?? "network"}): ${err.message}` };
    }
    throw err;
  }
}

// --- Google Gemini -----------------------------------------------------------

/** Gemini errors arrive as a JSON string; keep just the human-readable message. */
function readableGeminiError(raw: string): string {
  try {
    const msg = (JSON.parse(raw) as { error?: { message?: string } }).error?.message;
    if (msg) return msg.split("\n")[0];
  } catch {
    // not JSON
  }
  return raw.slice(0, 300);
}

const replyJsonSchema = z.toJSONSchema(ReplySchema);

// "Busy" / temporary errors worth retrying: rate limit, overload, server error.
const RETRYABLE = new Set([429, 500, 503]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Asks the main model; if Google says it's busy, waits and retries once,
 * then tries the backup models (GEMINI_FALLBACK_MODELS) in order.
 */
export async function askGemini(request: Request): Promise<ProviderResult> {
  const { GEMINI_MODEL, GEMINI_FALLBACK_MODELS } = geminiModels();
  const client = geminiFor(request.apiKey);

  const backups = GEMINI_FALLBACK_MODELS.filter((m) => m !== GEMINI_MODEL);
  let last: ProviderResult = { ok: false, reason: "Gemini didn't answer." };

  // Main model first. Retry it once after a short pause if it was only busy
  // (a used-up quota won't recover in seconds, so go straight to the backups).
  const first = await askGeminiModel(client, GEMINI_MODEL, request);
  if (first.ok || !first.retryable) return first;
  last = first;
  const attempts = first.keyProblem ? backups : [GEMINI_MODEL, ...backups];
  if (!first.keyProblem) await sleep(1500);

  let quotaHits = first.keyProblem ? 1 : 0;
  for (const model of attempts) {
    const result = await askGeminiModel(client, model, request);
    if (result.ok || !result.retryable) return result;
    console.warn(`Gemini ${model} unavailable: ${result.reason}`);
    if (result.keyProblem) quotaHits++;
    last = result;
  }
  // Only call it a key problem if every model said "quota"; otherwise Google was just busy.
  return last.ok ? last : { ...last, keyProblem: quotaHits === attempts.length + 1 };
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
      const message = readableGeminiError(err.message);
      const quota = err.status === 429 && QUOTA_WORDS.test(message);
      const keyProblem = quota || err.status === 401 || err.status === 403 || (err.status === 400 && /api key/i.test(message));
      // A used-up quota is per model, so the backup models are still worth trying.
      const retryable = RETRYABLE.has(err.status);
      if (!retryable) console.error(`Gemini API error ${err.status} (${model}):`, message);
      return { ok: false, retryable, keyProblem, reason: `Gemini API error (${err.status}, ${model}): ${message}` };
    }
    throw err;
  }
}

// --- Checking a key before saving it ------------------------------------------

/** Makes a free call (list models) to check the key works. Returns an error message, or null if OK. */
export async function verifyApiKey(provider: AIProvider, apiKey: string): Promise<string | null> {
  try {
    if (provider === "openai") {
      await new OpenAI({ apiKey, maxRetries: 0, timeout: 15_000 }).models.list();
    } else {
      const pager = await new GoogleGenAI({ apiKey }).models.list({ config: { pageSize: 1 } });
      void pager;
    }
    return null;
  } catch (err) {
    if (err instanceof OpenAI.APIError) {
      return err.status === 401 ? "OpenAI rejected this key. Copy it again from platform.openai.com → API keys." : `OpenAI said: ${err.message}`;
    }
    if (err instanceof ApiError) {
      const message = readableGeminiError(err.message);
      return /api key/i.test(message) ? "Google rejected this key. Copy it again from aistudio.google.com → API keys." : `Google said: ${message}`;
    }
    return "Couldn't reach the AI provider. Check the internet connection and try again.";
  }
}
