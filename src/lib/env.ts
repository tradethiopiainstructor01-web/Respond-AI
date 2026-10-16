import "server-only";
import { z } from "zod";

// Each feature validates only the variables it needs, so e.g. saving an
// encrypted token works before an AI key has been added.

function read<S extends z.ZodType>(group: string, schema: S): z.infer<S> {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Missing or invalid settings for ${group} in .env.local / Railway:\n${problems.join("\n")}`);
  }
  return parsed.data;
}

// --- AI provider -------------------------------------------------------------

export type AIProvider = "openai" | "gemini";

/**
 * Which AI writes the replies: AI_PROVIDER="gemini" or "openai".
 * If it isn't set, Gemini is used when only a Gemini key exists.
 */
export function aiProvider(): AIProvider {
  const v = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (v === "gemini" || v === "openai") return v;
  return hasAIKey("gemini") && !hasAIKey("openai") ? "gemini" : "openai";
}

export const providerLabel = (p: AIProvider) => (p === "gemini" ? "Google Gemini" : "OpenAI");

export function hasAIKey(p: AIProvider = aiProvider()): boolean {
  return Boolean((p === "gemini" ? process.env.GEMINI_API_KEY : process.env.OPENAI_API_KEY)?.trim());
}

const OpenAISchema = z.object({
  OPENAI_API_KEY: z.string().min(1, "OPENAI_API_KEY is required (platform.openai.com → API keys)"),
  OPENAI_MODEL: z.string().trim().min(1).default("gpt-5.5"),
  // Optional: only for reasoning models. Leave empty if your model doesn't support it.
  OPENAI_REASONING_EFFORT: z
    .enum(["none", "minimal", "low", "medium", "high", ""])
    .optional()
    .transform((v) => v || undefined),
});

const GeminiSchema = z.object({
  GEMINI_API_KEY: z.string().min(1, "GEMINI_API_KEY is required (aistudio.google.com → Get API key)"),
  GEMINI_MODEL: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || "gemini-3.8-flash"),
  // Backup models tried in order when the main one is overloaded (comma-separated).
  GEMINI_FALLBACK_MODELS: z
    .string()
    .optional()
    .transform((v) =>
      (v?.trim() ? v : "gemini-3.7-flash,gemini-3.6-flash")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
});

export const openaiEnv = () => read("OpenAI", OpenAISchema);
export const geminiEnv = () => read("Google Gemini", GeminiSchema);

// --- Encryption --------------------------------------------------------------

const EncryptionSchema = z.object({
  ENCRYPTION_KEY: z.string().min(1, "ENCRYPTION_KEY is required"),
});

export const encryptionEnv = () => read("encryption", EncryptionSchema);
