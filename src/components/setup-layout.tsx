import Link from "next/link";
import type { ReactNode } from "react";
import { ChannelIcon, type ChannelIconKey } from "./channel-icons";

export type Resource = { label: string; href: string };

/**
 * Two-column setup page: channel identity and help links on the left,
 * the setup steps on the right. Stacks on small screens.
 */
export function SetupLayout({
  icon,
  name,
  description,
  resources = [],
  backHref = "/connections",
  backLabel = "Back",
  children,
}: {
  icon: ChannelIconKey;
  name: string;
  description: string;
  resources?: Resource[];
  backHref?: string;
  backLabel?: string;
  children: ReactNode;
}) {
  return (
    <div className="-mx-4 -my-6 grid min-h-screen sm:-mx-6 lg:-my-8 lg:grid-cols-[17rem_1fr]">
      <aside className="border-b border-navy-100 bg-white px-6 py-8 lg:border-r lg:border-b-0">
        <ChannelIcon channel={icon} size="lg" />
        <h1 className="mt-6 text-2xl font-bold text-navy-900">{name}</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">{description}</p>
        {resources.length ? (
          <div className="mt-8">
            <h2 className="text-base font-semibold text-navy-900">Additional Resources</h2>
            <ul className="mt-3 space-y-2">
              {resources.map((r) => (
                <li key={r.href} className="flex gap-2 text-sm">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-navy-700" aria-hidden="true" />
                  <a href={r.href} target="_blank" rel="noopener noreferrer" className="text-navy-700 hover:underline">
                    {r.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </aside>
      <section className="px-4 py-6 sm:px-10 lg:py-8">
        <Link href={backHref} className="mb-8 inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
          <span aria-hidden="true">‹</span> {backLabel}
        </Link>
        <div className="max-w-3xl">{children}</div>
      </section>
    </div>
  );
}

/** Two big choices, as on the "Connect Telegram Bot" screen. */
export function ChoiceLinks({ primary, secondary }: { primary: { label: string; href: string }; secondary: { label: string; href: string } }) {
  return (
    <div className="flex flex-wrap items-center gap-6">
      <Link href={primary.href} className="btn btn-primary">
        {primary.label}
      </Link>
      <Link href={secondary.href} className="text-sm font-semibold text-navy-700 hover:underline">
        {secondary.label}
      </Link>
    </div>
  );
}

export function Steps({ children }: { children: ReactNode }) {
  return <ol className="space-y-4 text-sm [counter-reset:step]">{children}</ol>;
}

export function Step({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <li className="flex gap-3 [counter-increment:step]">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white before:content-[counter(step)]" />
      <div className="pt-0.5">
        <p className="font-semibold text-navy-900">{title}</p>
        {children ? <div className="mt-1 text-slate-600">{children}</div> : null}
      </div>
    </li>
  );
}
