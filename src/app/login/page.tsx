import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/authz";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in · TradeEthiopia Staff Assistant" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/dashboard");
  const { error } = await searchParams;

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-900 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <p className="text-3xl font-bold text-white">
            Trade<span className="text-gold-400">Ethiopia</span>
          </p>
          <p className="mt-1 text-sm text-navy-100">Staff Assistant</p>
        </div>
        <div className="card">
          <h1 className="mb-4 text-lg font-semibold text-navy-900">Log in</h1>
          {error === "session" ? (
            <p className="mb-4 rounded-lg bg-gold-100 px-3 py-2 text-sm text-navy-900">
              Your session has ended or your account is inactive. Please log in again.
            </p>
          ) : null}
          <LoginForm />
          <p className="mt-5 border-t border-navy-50 pt-4 text-center text-sm text-slate-600">
            New here?{" "}
            <Link href="/signup" className="font-semibold text-navy-700 hover:underline">
              Create an account
            </Link>
          </p>
        </div>
        <p className="mt-6 text-center text-xs text-navy-100">
          Forgot your password? Ask an administrator to reset it.
        </p>
      </div>
    </div>
  );
}
