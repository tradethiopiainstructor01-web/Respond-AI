"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import { signupAction, type SignupState } from "@/actions/signup";
import { FormMessage } from "@/components/action-form";

export function SignupForm({ departments }: { departments: string[] }) {
  const [state, formAction, pending] = useActionState<SignupState, FormData>(signupAction, null);

  if (state?.ok) {
    return (
      <div className="text-center">
        <p className="text-4xl" aria-hidden="true">✅</p>
        <h1 className="mt-3 text-lg font-semibold text-navy-900">Account created</h1>
        <p className="mt-2 text-sm text-slate-600">
          An administrator will review and approve your account. You can log in once it&apos;s approved.
        </p>
        <Link href="/login" className="btn btn-primary mt-5">Go to log in</Link>
      </div>
    );
  }

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(() => formAction(new FormData(e.currentTarget)));
      }}
      className="space-y-4"
    >
      <div>
        <h1 className="text-lg font-semibold text-navy-900">Create your account</h1>
        <p className="mt-1 text-sm text-slate-600">An administrator approves new accounts before they can be used.</p>
      </div>
      <div>
        <label htmlFor="name" className="label">Full name</label>
        <input id="name" name="name" required maxLength={120} autoComplete="name" className="input" />
      </div>
      <div>
        <label htmlFor="email" className="label">Work email</label>
        <input id="email" name="email" type="email" required autoComplete="email" className="input" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="department" className="label">Department</label>
          <select id="department" name="department" defaultValue="" className="input">
            <option value="">None (personal use)</option>
            {departments.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="jobTitle" className="label">Job title (optional)</label>
          <input id="jobTitle" name="jobTitle" maxLength={120} autoComplete="organization-title" className="input" />
        </div>
      </div>
      <div>
        <label htmlFor="password" className="label">Password</label>
        <input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className="input" />
        <p className="hint">At least 10 characters.</p>
      </div>
      <div>
        <label htmlFor="confirm" className="label">Confirm password</label>
        <input id="confirm" name="confirm" type="password" required minLength={10} autoComplete="new-password" className="input" />
      </div>
      <p className="hint -mt-2">
        No department and no job title? Your assistant works as a <strong>personal</strong> assistant, without anything about TradeEthiopia.
      </p>
      <button type="submit" disabled={pending} className="btn btn-primary w-full">
        {pending ? "Creating account…" : "Create account"}
      </button>
      {state && !state.ok ? <FormMessage ok={false} message={state.message} /> : null}
    </form>
  );
}
