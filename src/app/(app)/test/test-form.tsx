"use client";

import { startTransition, useActionState } from "react";
import { testAssistantAction, type TestState } from "@/actions/assistant";
import { FormMessage } from "@/components/action-form";
import { Badge } from "@/components/ui";
import { CHANNELS, CHANNEL_LABELS } from "@/lib/constants";

export function TestForm() {
  const [state, formAction, pending] = useActionState<TestState, FormData>(testAssistantAction, null);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form
        action={formAction}
        onSubmit={(e) => {
          e.preventDefault();
          const formData = new FormData(e.currentTarget);
          startTransition(() => formAction(formData));
        }}
        className="card space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="channel" className="label">Channel</label>
            <select id="channel" name="channel" defaultValue="telegram" className="input">
              {CHANNELS.map((c) => (
                <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="senderName" className="label">Sender name</label>
            <input id="senderName" name="senderName" maxLength={120} className="input" placeholder="e.g. Abebe Kebede" />
          </div>
        </div>
        <div>
          <label htmlFor="senderId" className="label">Sender identifier</label>
          <input id="senderId" name="senderId" required maxLength={200} className="input" placeholder="@username, email or phone" />
          <p className="hint">Use an identifier from your exception list to check that it gets skipped.</p>
        </div>
        <div>
          <label htmlFor="text" className="label">Message</label>
          <textarea id="text" name="text" required rows={6} maxLength={4000} className="input" placeholder="Selam, how much does a stand at the next expo cost?" />
        </div>
        <button type="submit" disabled={pending} className="btn btn-primary">
          {pending ? "Asking the assistant…" : "Test reply"}
        </button>
        {state && !state.ok ? <FormMessage ok={false} message={state.message} /> : null}
      </form>

      <section className="card" aria-live="polite">
        <h2 className="mb-3 font-semibold text-navy-900">Result</h2>
        {pending ? (
          <p className="text-sm text-slate-500">Working…</p>
        ) : state?.ok ? (
          <Result state={state} />
        ) : (
          <p className="text-sm text-slate-500">Submit a message to see the result.</p>
        )}
      </section>
    </div>
  );
}

function Result({ state }: { state: Extract<TestState, { ok: true }> }) {
  const { preview } = state;

  if (preview.exception) {
    return (
      <div className="space-y-2 text-sm">
        <Badge color="gray">Skipped: exception list</Badge>
        <p>
          This sender matches <strong>{preview.exception.label || preview.exception.identifier}</strong> on your exception list. The assistant
          would <strong>not reply</strong>, create no draft, and send no notification.
        </p>
      </div>
    );
  }

  const result = preview.result;
  if (!result) return null;
  const paused = !preview.globalAiEnabled || !preview.userAiEnabled;

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-2">
        {result.reply === null ? (
          <Badge color="red">No reply: AI unavailable</Badge>
        ) : result.handledBy === "ai" ? (
          <Badge color="green">Confident reply</Badge>
        ) : (
          <Badge color="gold">Says it will check · needs your follow-up</Badge>
        )}
        {paused ? <Badge color="red">Would not send: assistant paused</Badge> : null}
      </div>
      {paused && result.reply !== null ? (
        <p className="text-slate-600">
          {!preview.globalAiEnabled ? "AI replies are paused for the whole company." : "Your assistant is paused."} Here is what it would
          send once switched on:
        </p>
      ) : null}
      {result.reply === null ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-red-700">
          Nothing would be sent to the sender. The message would only be flagged for you on the dashboard.
        </p>
      ) : (
        <div className="rounded-lg border-l-4 border-gold-500 bg-gold-100/50 px-3 py-2">
          <p className="whitespace-pre-line">{result.reply}</p>
        </div>
      )}
      {result.reason ? <p className="text-xs text-slate-500">Why: {result.reason}</p> : null}
      {result.provider ? <p className="text-xs text-slate-400">AI: {result.provider}</p> : null}
      {result.handledBy === "needs-human" ? (
        <p className="text-xs text-slate-500">In real use, this message would be marked &quot;needs follow-up&quot; on your dashboard.</p>
      ) : null}
    </div>
  );
}
