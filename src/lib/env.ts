import "server-only";
import { z } from "zod";

// Each feature validates only the variables it needs, so e.g. saving an
// encrypted token works before the OpenAI key has been added.

function read<S extends z.ZodType>(group: string, schema: S): z.infer<S> {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Missing or invalid settings for ${group} in .env.local / Vercel:\n${problems.join("\n")}`);
  }
  return parsed.data;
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

const EncryptionSchema = z.object({
  ENCRYPTION_KEY: z.string().min(1, "ENCRYPTION_KEY is required"),
});

export const openaiEnv = () => read("the AI assistant", OpenAISchema);
export const encryptionEnv = () => read("encryption", EncryptionSchema);

/** True when the OpenAI API key is configured (used to show a friendly notice instead of an error). */
export const hasOpenAIKey = () => Boolean(process.env.OPENAI_API_KEY?.trim());
