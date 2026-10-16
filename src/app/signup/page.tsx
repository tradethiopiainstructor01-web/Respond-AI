import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/authz";
import { getDepartments } from "@/lib/departments";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create an account · TradeEthiopia Staff Assistant" };

export default async function SignupPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  const departments = (await getDepartments({ activeOnly: true })).map((d) => d.name);

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-900 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <p className="text-3xl font-bold text-white">
            Trade<span className="text-gold-400">Ethiopia</span>
          </p>
          <p className="mt-1 text-sm text-navy-100">Staff Assistant</p>
        </div>
        <div className="card">
          <SignupForm departments={departments} />
        </div>
        <p className="mt-6 text-center text-sm text-navy-100">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-gold-400 hover:text-gold-100">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
