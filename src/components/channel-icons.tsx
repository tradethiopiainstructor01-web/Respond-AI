import type { ReactNode } from "react";

// Simple line icons (Feather-style) on a coloured tile, one per channel.

export type ChannelIconKey = "telegram" | "whatsapp" | "messenger" | "instagram" | "gmail" | "email";

const BG: Record<ChannelIconKey, string> = {
  telegram: "bg-[#229ED9]",
  whatsapp: "bg-[#25D366]",
  messenger: "bg-gradient-to-br from-[#0866FF] to-[#A033FF]",
  instagram: "bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF]",
  gmail: "bg-[#EA4335]",
  email: "bg-navy-800",
};

const GLYPH: Record<ChannelIconKey, ReactNode> = {
  telegram: (
    <>
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </>
  ),
  whatsapp: (
    <>
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      <path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a3.5 3.5 0 0 1-1.8-1.8l.8-1-1-2z" />
    </>
  ),
  messenger: (
    <>
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      <polyline points="7.5 13.5 10.5 10.5 13 12.5 16.5 9.5" />
    </>
  ),
  instagram: (
    <>
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </>
  ),
  gmail: (
    <>
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
      <polyline points="22,6 12,13 2,6" />
    </>
  ),
  email: (
    <>
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
      <polyline points="22,6 12,13 2,6" />
    </>
  ),
};

const SIZES = {
  sm: { box: "size-9 rounded-lg", icon: "size-5" },
  md: { box: "size-12 rounded-full", icon: "size-6" },
  lg: { box: "size-24 rounded-3xl", icon: "size-12" },
} as const;

export function ChannelIcon({ channel, size = "md" }: { channel: ChannelIconKey; size?: keyof typeof SIZES }) {
  const { box, icon } = SIZES[size];
  return (
    <span className={`inline-flex shrink-0 items-center justify-center text-white shadow-sm ${box} ${BG[channel]}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={icon}>
        {GLYPH[channel]}
      </svg>
    </span>
  );
}
