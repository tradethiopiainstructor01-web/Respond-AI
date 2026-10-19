import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { providerLabel } from "@/lib/env";
import { removeAIKeyAction, saveAIKeyAction } from "@/actions/ai-key";
import { UserAIKey } from "@/models/UserAIKey";
import { ActionForm, SubmitButton } from "./action-form";
import { Badge, formatDateTime } from "./ui";

/** "My AI key": each person's own Gemini or OpenAI key, required for their assistant. */
export async function AIKeySection({ userId }: { userId: string }) {
  await connectDB();
  const key = await UserAIKey.findOne({ userId: new Types.ObjectId(userId) }).lean();

  return (
    <section id="ai-key" className={`card mb-6 ${key ? "" : "border-gold-400 ring-1 ring-gold-400/40"}`}>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h2 className="font-semibold text-navy-900">My AI key</h2>
        {!key ? (
          <Badge color="gold">Required</Badge>
        ) : key.status === "ok" ? (
          <Badge color="green">Working</Badge>
        ) : (
          <Badge color="red">Problem</Badge>
        )}
      </div>
      <p className="mb-4 text-sm text-slate-600">
        Your assistant writes replies with <strong>your own</strong> Google Gemini or OpenAI key. Without a working key it sends no replies; messages are
        only flagged for you.
      </p>

      {key ? (
        <div className="mb-4 rounded-lg bg-navy-50 px-3 py-2 text-sm">
          <p>
            <strong>{providerLabel(key.provider)}</strong> key ending in <span className="font-mono">…{key.last4}</span>
          </p>
          {key.status === "error" ? (
            <p className="mt-1 text-red-700">
              {key.statusNote || "The provider rejected the key."} ({formatDateTime(key.statusAt)})
            </p>
          ) : null}
        </div>
      ) : null}

      <ActionForm action={saveAIKeyAction} resetOnSuccess className="grid gap-4 sm:grid-cols-[12rem_1fr]">
        <div>
          <label htmlFor="provider" className="label">Provider</label>
          <select id="provider" name="provider" defaultValue={key?.provider ?? "gemini"} className="input">
            <option value="gemini">Google Gemini</option>
            <option value="openai">OpenAI</option>
          </select>
        </div>
        <div>
          <label htmlFor="apiKey" className="label">{key ? "Replace with a new key" : "API key"}</label>
          <input id="apiKey" name="apiKey" type="password" required autoComplete="off" spellCheck={false} className="input font-mono" placeholder="Paste your key" />
        </div>
        <div className="text-xs text-slate-500 sm:col-span-2">
          Get a key: <strong>Gemini</strong> at{" "}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" className="text-navy-700 underline">
            aistudio.google.com/apikey
          </a>{" "}
          · <strong>OpenAI</strong> at{" "}
          <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer" className="text-navy-700 underline">
            platform.openai.com/api-keys
          </a>
          . Turn on billing: free keys have small daily limits, and the provider may use free-tier messages for training. The key is checked, stored
          encrypted, and never shown again.
        </div>
        <div className="sm:col-span-2">
          <SubmitButton pendingText="Checking key…">{key ? "Save new key" : "Save key"}</SubmitButton>
        </div>
      </ActionForm>

      {key ? (
        <ActionForm action={removeAIKeyAction} confirm="Remove your AI key? Your assistant will stop replying." className="mt-3">
          <SubmitButton className="btn btn-danger" pendingText="Removing…">Remove key</SubmitButton>
        </ActionForm>
      ) : null}
    </section>
  );
}
