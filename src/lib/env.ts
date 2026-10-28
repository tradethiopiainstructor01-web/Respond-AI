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
// Each person adds their own AI key (My profile → My AI key). The settings
// below only choose which models are used with those keys.

export type AIProvider = "openai" | "gemini";

export const providerLabel = (p: AIProvider) => (p === "gemini" ? "Google Gemini" : "OpenAI");

const OpenAISchema = z.object({
  OPENAI_MODEL: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || "gpt-5.5"),
  // Optional: only for reasoning models. Leave empty if your model doesn't support it.
  OPENAI_REASONING_EFFORT: z
    .enum(["none", "minimal", "low", "medium", "high", ""])
    .optional()
    .transform((v) => v || undefined),
});

const DEFAULT_GEMINI_BACKUPS = [
  "gemini-3.6-flash",
  "gemini-flash-lite-latest",
  "gemini-3.5-flash-lite",
  "gemini-3.7-flash",
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite",
];

const GeminiSchema = z.object({
  GEMINI_MODEL: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || "gemini-3.8-flash"),
  // Backup models tried in order when the main one is overloaded (comma-separated).
  // Any models set here are tried first; the built-in backups are always added
  // after them, so an old or short setting can't make the assistant give up early.
  GEMINI_FALLBACK_MODELS: z
    .string()
    .optional()
    .transform((v) => {
      const configured = (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      return [...new Set([...configured, ...DEFAULT_GEMINI_BACKUPS])];
    }),
});

export const openaiModels = () => read("OpenAI", OpenAISchema);
export const geminiModels = () => read("Google Gemini", GeminiSchema);

// --- Encryption --------------------------------------------------------------

const EncryptionSchema = z.object({
  ENCRYPTION_KEY: z.string().min(1, "ENCRYPTION_KEY is required"),
});

export const encryptionEnv = () => read("encryption", EncryptionSchema);
