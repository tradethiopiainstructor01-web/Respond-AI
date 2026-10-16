"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { loginAction } from "@/actions/auth";

export function LoginForm() {
  return (
    <ActionForm action={loginAction} className="space-y-4">
      <div>
        <label htmlFor="email" className="label">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required className="input" />
      </div>
      <div>
        <label htmlFor="password" className="label">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
      </div>
      <SubmitButton pendingText="Logging in…" className="btn btn-primary w-full">
        Log in
      </SubmitButton>
    </ActionForm>
  );
}
