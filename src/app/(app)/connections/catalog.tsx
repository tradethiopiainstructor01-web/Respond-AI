"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChannelIcon, type ChannelIconKey } from "@/components/channel-icons";

export type CardState = "connected" | "attention" | "in-progress" | "available" | "not-configured" | "managed" | "coming-soon";

export type CatalogCard = {
  key: ChannelIconKey;
  name: string;
  description: string;
  category: "messaging" | "email";
  href?: string;
  state: CardState;
  note?: string;
};

const TABS = [
  { key: "all", label: "All" },
  { key: "messaging", label: "Business Messaging" },
  { key: "email", label: "Email" },
  { key: "connected", label: "Connected" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const RIBBON: Partial<Record<CardState, { text: string; className: string }>> = {
  connected: { text: "Connected", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  attention: { text: "Needs attention", className: "bg-red-50 text-red-700 ring-red-200" },
  "in-progress": { text: "Setup in progress", className: "bg-gold-100 text-gold-600 ring-gold-400/40" },
  "coming-soon": { text: "Coming soon", className: "bg-navy-50 text-navy-700 ring-navy-100" },
};

const BUTTON_LABEL: Record<CardState, string> = {
  connected: "Manage",
  attention: "Fix",
  "in-progress": "Continue",
  available: "Connect",
  "not-configured": "Not set up",
  managed: "Managed by admin",
  "coming-soon": "Connect",
};

export function ChannelCatalog({ cards }: { cards: CatalogCard[] }) {
  const [tab, setTab] = useState<TabKey>("all");
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cards.filter((c) => {
      if (tab === "connected" && c.state !== "connected" && c.state !== "attention") return false;
      if ((tab === "messaging" || tab === "email") && c.category !== tab) return false;
      return !q || c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q);
    });
  }, [cards, tab, query]);

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 border-b border-navy-100 lg:flex-row lg:items-end lg:justify-between">
        <div className="-mb-px flex gap-5 overflow-x-auto" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`border-b-2 pb-3 text-sm font-semibold whitespace-nowrap transition ${
                tab === t.key ? "border-navy-900 text-navy-900" : "border-transparent text-slate-500 hover:text-navy-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="relative mb-3 block lg:w-72">
          <span className="sr-only">Search apps</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <line x1="21" y1="21" x2="16.5" y2="16.5" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search apps"
            className="input pl-9"
          />
        </label>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          {tab === "connected" && !query ? "You haven't connected any apps yet." : "No apps match your search."}
        </p>
      ) : (
        <div className="grid gap-x-5 gap-y-8 pt-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((c) => (
            <ChannelCard key={c.key} card={c} />
          ))}
        </div>
      )}
    </>
  );
}

function ChannelCard({ card }: { card: CatalogCard }) {
  const ribbon = RIBBON[card.state];
  const disabled = card.state === "coming-soon" || card.state === "not-configured" || card.state === "managed" || !card.href;

  return (
    <article className="relative flex flex-col rounded-xl border border-navy-100 bg-gradient-to-br from-white to-navy-50/60 p-5 shadow-sm transition hover:shadow-md">
      {ribbon ? (
        <span className={`absolute -top-3 left-4 rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${ribbon.className}`}>
          {ribbon.text}
        </span>
      ) : null}

      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-navy-900">{card.name}</h2>
          <p className="mt-1 text-sm text-slate-600">{card.description}</p>
        </div>
        <ChannelIcon channel={card.key} />
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-navy-100 pt-4">
        <p className="text-xs text-slate-500">{card.note ?? ""}</p>
        {disabled ? (
          <button type="button" disabled className="btn btn-ghost px-4 py-1.5">
            {BUTTON_LABEL[card.state]}
          </button>
        ) : (
          <Link
            href={card.href!}
            className={`btn px-4 py-1.5 ${card.state === "available" ? "btn-ghost" : card.state === "attention" ? "btn-danger" : "btn-primary"}`}
          >
            {BUTTON_LABEL[card.state]}
          </Link>
        )}
      </div>
    </article>
  );
}
