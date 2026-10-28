"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

const STAFF_LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/messages", label: "Messages" },
  { href: "/test", label: "Test my assistant" },
  { href: "/connections", label: "Connected apps" },
  { href: "/knowledge", label: "My knowledge" },
  { href: "/profile", label: "My profile" },
  { href: "/tasks", label: "My tasks" },
  { href: "/exceptions", label: "Exception list" },
];

const ADMIN_LINKS = [
  { href: "/admin/staff", label: "Staff" },
  { href: "/admin/departments", label: "Departments" },
  { href: "/admin/knowledge", label: "Company knowledge" },
  { href: "/admin/telegram", label: "Telegram" },
  { href: "/admin/settings", label: "Global settings" },
  { href: "/admin/logs", label: "Activity log" },
];

export function AppNav({
  isAdmin,
  footer,
  badges = {},
}: {
  isAdmin: boolean;
  footer: ReactNode;
  /** Counts shown next to menu items, keyed by href (e.g. pending approvals). */
  badges?: Record<string, number>;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const totalBadges = Object.values(badges).reduce((a, b) => Math.max(a, b), 0);

  const link = (l: { href: string; label: string }) => {
    const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
    const count = badges[l.href] ?? 0;
    return (
      <Link
        key={l.href}
        href={l.href}
        onClick={() => setOpen(false)}
        aria-current={active ? "page" : undefined}
        className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
          active ? "bg-gold-500 text-navy-950" : "text-navy-100 hover:bg-navy-800 hover:text-white"
        }`}
      >
        {l.label}
        {count > 0 ? (
          <span
            className={`rounded-full px-2 text-xs font-bold ${active ? "bg-navy-900 text-white" : "bg-gold-500 text-navy-950"}`}
            aria-label={`${count} waiting`}
          >
            {count}
          </span>
        ) : null}
      </Link>
    );
  };

  return (
    <aside className="bg-navy-900 text-white md:fixed md:inset-y-0 md:left-0 md:flex md:w-60 md:flex-col">
      <div className="flex items-center justify-between px-4 py-4">
        <Link href="/dashboard" className="leading-tight">
          <span className="block text-base font-bold">
            Trade<span className="text-gold-400">Ethiopia</span>
          </span>
          <span className="block text-xs text-navy-100">Staff Assistant</span>
        </Link>
        <button
          type="button"
          className="rounded-lg border border-navy-700 px-3 py-1.5 text-sm md:hidden"
          aria-expanded={open}
          aria-controls="app-nav"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? "Close" : "Menu"}
          {!open && totalBadges > 0 ? (
            <span className="ml-2 rounded-full bg-gold-500 px-1.5 text-xs font-bold text-navy-950">{totalBadges}</span>
          ) : null}
        </button>
      </div>
      <nav id="app-nav" className={`${open ? "block" : "hidden"} space-y-6 px-3 pb-4 md:block md:flex-1 md:overflow-y-auto`}>
        <div className="space-y-1">{STAFF_LINKS.map(link)}</div>
        {isAdmin ? (
          <div className="space-y-1">
            <p className="px-3 text-xs font-semibold tracking-wide text-gold-400 uppercase">Admin</p>
            {ADMIN_LINKS.map(link)}
          </div>
        ) : null}
        <div className="border-t border-navy-800 pt-4 md:hidden">{footer}</div>
      </nav>
      <div className="hidden border-t border-navy-800 p-4 md:block">{footer}</div>
    </aside>
  );
}
