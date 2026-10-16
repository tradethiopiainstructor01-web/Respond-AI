"use client";

import { startTransition, useActionState } from "react";
import { getTelegramLinkAction, type LinkState } from "@/actions/telegram";
import { FormMessage } from "@/components/action-form";

export function TelegramLinkButton({ label }: { label: string }) {
  const [state, formAction, pending] = useActionState<LinkState, FormData>(getTelegramLinkAction, null);

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(() => formAction(new FormData(e.currentTarget)));
      }}
    >
      <button type="submit" disabled={pending} className="btn btn-gold">
        {pending ? "Creating link…" : label}
      </button>
      {state?.ok ? (
        <div className="mt-3 rounded-lg bg-navy-50 p-3 text-sm">
          <a href={state.link} target="_blank" rel="noopener noreferrer" className="font-semibold break-all text-navy-700 underline">
            {state.link}
          </a>
          <p className="mt-2 text-slate-600">{state.message}</p>
        </div>
      ) : state ? (
        <FormMessage ok={false} message={state.message} />
      ) : null}
    </form>
  );
}
