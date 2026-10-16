import Link from "next/link";
import { Types } from "mongoose";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { FACEBOOK_RESOURCES, INSTAGRAM_RESOURCES, WHATSAPP_RESOURCES } from "@/lib/channel-resources";
import { assignMetaChannelAction, connectMetaChannelAction, removeMetaChannelAction } from "@/actions/meta";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { SetupLayout, Step, Steps, type Resource } from "@/components/setup-layout";
import type { ChannelIconKey } from "@/components/channel-icons";
import { Badge, EmptyState, formatDateTime } from "@/components/ui";
import { CompanyChannel } from "@/models/CompanyChannel";
import { externalIdsOf } from "@/models/ChannelConnection";
import { User } from "@/models/User";

type MetaChannel = "whatsapp" | "facebook" | "instagram";

type Field = { name: string; label: string; hint: ReactNode; placeholder?: string; secret?: boolean };

type ChannelConfig = {
  icon: ChannelIconKey;
  name: string;
  description: string;
  resources: Resource[];
  connectTitle: string;
  newOption: { label: string; hint: string };
  existingOption: { label: string; hint: string };
  newSteps: { title: string; body: ReactNode }[];
  fields: Field[];
  accountNoun: string;
  footnote?: ReactNode;
};

const TOKEN_HINT = (
  <>
    Use a <strong>permanent</strong> System User token from Meta Business Settings → Users → System users → Generate token. Temporary tokens
    from the developer dashboard expire after 24 hours.
  </>
);

const CONFIG: Record<MetaChannel, ChannelConfig> = {
  whatsapp: {
    icon: "whatsapp",
    name: "WhatsApp Business Platform (API)",
    description:
      "Connect a company WhatsApp Business number through Meta's Cloud API so the responsible staff member's assistant can reply to customers.",
    resources: WHATSAPP_RESOURCES,
    connectTitle: "Connect WhatsApp Business Platform (API)",
    newOption: {
      label: "Create and connect a new WhatsApp Business Platform (API) account",
      hint: "Select this option if you want to create a new WhatsApp Business Platform (API) account and connect it with a new phone number.",
    },
    existingOption: {
      label: "Connect an existing WhatsApp Business Platform (API) account",
      hint: "Select this option if you have created a WhatsApp Business Platform (API) account before.",
    },
    newSteps: [
      {
        title: "Create or open your Meta Business account",
        body: (
          <>
            At{" "}
            <a href="https://business.facebook.com" target="_blank" rel="noopener noreferrer" className="font-medium text-navy-700 underline">
              business.facebook.com
            </a>
            . Complete business verification for higher messaging limits.
          </>
        ),
      },
      {
        title: "Create an app and add WhatsApp",
        body: (
          <>
            At{" "}
            <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener noreferrer" className="font-medium text-navy-700 underline">
              developers.facebook.com/apps
            </a>{" "}
            → Create app → type <em>Business</em> → add the <strong>WhatsApp</strong> product.
          </>
        ),
      },
      {
        title: "Add your business phone number",
        body: "WhatsApp → API Setup → Add phone number, and verify it by SMS or call. The number must not be in use on the WhatsApp app (personal or Business app).",
      },
      { title: "Create a permanent access token", body: <>Business Settings → System users → add an admin system user → assign the app and your WhatsApp account → Generate token with <code>whatsapp_business_messaging</code> and <code>whatsapp_business_management</code>.</> },
      { title: "Copy the IDs", body: "In WhatsApp → API Setup, copy the Phone number ID and the WhatsApp Business Account ID." },
    ],
    fields: [
      { name: "phoneNumberId", label: "Phone number ID", hint: "WhatsApp → API Setup → Phone number ID (not the phone number itself).", placeholder: "106540352242922" },
      { name: "wabaId", label: "WhatsApp Business Account ID", hint: "WhatsApp → API Setup → WhatsApp Business Account ID.", placeholder: "102290129340398" },
      { name: "token", label: "Permanent access token", hint: TOKEN_HINT, secret: true },
    ],
    accountNoun: "number",
    footnote: (
      <>
        Personal WhatsApp and the <strong>WhatsApp Business app</strong> can&apos;t be connected. Only numbers on the WhatsApp Business Platform
        (Cloud API) are supported.
      </>
    ),
  },
  facebook: {
    icon: "messenger",
    name: "Facebook Messenger",
    description: "Connect the company Facebook Page so the responsible staff member's assistant can reply to Messenger conversations.",
    resources: FACEBOOK_RESOURCES,
    connectTitle: "Connect a Facebook Page",
    newOption: { label: "Set up Messenger access for a Page", hint: "Select this if you haven't created a Meta app with Messenger access for your Page yet." },
    existingOption: { label: "Connect a Page I already have access to", hint: "Select this if you already have the Page ID and a Page access token." },
    newSteps: [
      { title: "Make sure you're an admin of the Facebook Page", body: "Business Settings → Accounts → Pages." },
      { title: "Create an app and add Messenger", body: "developers.facebook.com/apps → Create app (Business) → add the Messenger product." },
      { title: "Generate a Page access token", body: <>Messenger → Settings → Access tokens → add your Page → Generate token. For a token that doesn&apos;t expire, use a System User token with <code>pages_messaging</code> and <code>pages_manage_metadata</code>.</> },
      { title: "Copy the Page ID", body: "On your Page: About → Page transparency, or Business Settings → Pages." },
    ],
    fields: [
      { name: "pageId", label: "Page ID", hint: "Numbers only, e.g. from Business Settings → Pages.", placeholder: "104857362819374" },
      { name: "token", label: "Page access token", hint: TOKEN_HINT, secret: true },
    ],
    accountNoun: "Page",
  },
  instagram: {
    icon: "instagram",
    name: "Instagram",
    description: "Connect the company Instagram professional account so the responsible staff member's assistant can reply to direct messages.",
    resources: INSTAGRAM_RESOURCES,
    connectTitle: "Connect an Instagram account",
    newOption: { label: "Set up Instagram messaging", hint: "Select this if the Instagram account isn't linked to a Facebook Page and a Meta app yet." },
    existingOption: { label: "Connect an account I already have access to", hint: "Select this if you already have the Instagram account ID and an access token." },
    newSteps: [
      { title: "Switch to a professional account", body: "Instagram app → Settings → Account type and tools → Switch to professional account (Business)." },
      { title: "Link it to the company Facebook Page", body: "Facebook Page → Settings → Linked accounts → Instagram." },
      { title: "Allow message access", body: "Instagram app → Settings → Messages and story replies → Message controls → Connected tools → Allow access to messages." },
      { title: "Create an app with Instagram messaging", body: <>In the Meta app, add the Instagram / Messenger product and generate a token with <code>instagram_basic</code> and <code>instagram_manage_messages</code>.</> },
      { title: "Copy the Instagram account ID", body: "Shown next to the account in the app's Instagram settings (numbers only)." },
    ],
    fields: [
      { name: "igUserId", label: "Instagram account ID", hint: "The numeric Instagram professional account ID, not the @username.", placeholder: "17841400000000000" },
      { name: "token", label: "Access token", hint: TOKEN_HINT, secret: true },
    ],
    accountNoun: "account",
  },
};

export async function MetaChannelPage({ channel, searchParams }: { channel: MetaChannel; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const mode = typeof sp.mode === "string" ? sp.mode : undefined;
  const cfg = CONFIG[channel];
  const base = `/connections/${channel}`;
  const isAdmin = user.role === "admin";

  await connectDB();
  const accounts = await CompanyChannel.find({
    channel,
    ...(isAdmin ? {} : { assignedUserId: new Types.ObjectId(user.id) }),
  })
    .sort({ createdAt: 1 })
    .lean();
  const staff = isAdmin ? await User.find({ active: true }, { name: 1, jobTitle: 1 }).sort({ name: 1 }).lean() : [];
  const staffOptions = staff.map((s) => ({ id: String(s._id), label: s.jobTitle ? `${s.name} (${s.jobTitle})` : s.name }));
  const nameOf = new Map(staffOptions.map((s) => [s.id, s.label]));

  return (
    <SetupLayout icon={cfg.icon} name={cfg.name} description={cfg.description} resources={cfg.resources} backLabel="App Catalog">
      <p className="mb-8 rounded-lg bg-gold-100 px-4 py-3 text-sm text-navy-900">
        <strong>Setup step.</strong> Accounts are verified with Meta and saved now. Receiving and replying to messages on this channel is switched on in
        the next phase (Phase 4).
      </p>

      {accounts.length ? (
        <section className="mb-10">
          <h2 className="mb-3 text-lg font-semibold text-navy-900">
            {isAdmin ? `Connected ${cfg.accountNoun}s` : `Assigned to you`}
          </h2>
          <ul className="space-y-3">
            {accounts.map((a) => {
              const ext = externalIdsOf(a);
              const id = String(a._id);
              return (
                <li key={id} className="card">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-navy-900">{a.name}</p>
                    {a.status === "active" ? <Badge color="green">Live</Badge> : <Badge color="gold">Verified, not live yet</Badge>}
                  </div>
                  <p className="mt-1 font-mono text-xs text-slate-500">
                    {Object.entries(ext)
                      .filter(([k]) => k.endsWith("Id"))
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(" · ")}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Added {formatDateTime(a.createdAt)}</p>
                  {isAdmin ? (
                    <div className="mt-4 flex flex-col gap-3 border-t border-navy-50 pt-4 sm:flex-row sm:items-end sm:justify-between">
                      <ActionForm action={assignMetaChannelAction} className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-end">
                        <input type="hidden" name="id" value={id} />
                        <div className="flex-1">
                          <label htmlFor={`assign-${id}`} className="label">Responsible staff member</label>
                          <select id={`assign-${id}`} name="assignedUserId" defaultValue={a.assignedUserId ? String(a.assignedUserId) : ""} className="input">
                            {!a.assignedUserId || !nameOf.has(String(a.assignedUserId)) ? <option value="">Choose…</option> : null}
                            {staffOptions.map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </select>
                        </div>
                        <SubmitButton className="btn btn-ghost">Save</SubmitButton>
                      </ActionForm>
                      <ActionForm action={removeMetaChannelAction} confirm={`Remove ${a.name}?`}>
                        <input type="hidden" name="id" value={id} />
                        <SubmitButton className="btn btn-danger" pendingText="Removing…">Remove</SubmitButton>
                      </ActionForm>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {!isAdmin ? (
        accounts.length ? null : (
          <EmptyState>Company {cfg.accountNoun}s are connected by an administrator. None is assigned to you yet.</EmptyState>
        )
      ) : mode === "new" ? (
        <>
          <h2 className="text-2xl font-bold text-navy-900">{cfg.newOption.label}</h2>
          <p className="mt-1 mb-6 text-sm text-slate-600">Do this once in Meta&apos;s tools, then come back to connect it.</p>
          <Steps>
            {cfg.newSteps.map((s) => (
              <Step key={s.title} title={s.title}>{s.body}</Step>
            ))}
          </Steps>
          <div className="mt-8 flex flex-wrap items-center gap-6">
            <Link href={`${base}?mode=existing`} className="btn btn-primary">I&apos;ve finished. Connect it</Link>
            <Link href={base} className="text-sm font-semibold text-navy-700 hover:underline">Cancel</Link>
          </div>
        </>
      ) : mode === "existing" ? (
        <>
          <h2 className="text-2xl font-bold text-navy-900">{cfg.existingOption.label}</h2>
          <p className="mt-1 mb-6 text-sm text-slate-600">The details are checked with Meta, and the token is stored encrypted.</p>
          <ActionForm action={connectMetaChannelAction} resetOnSuccess className="max-w-xl space-y-4">
            <input type="hidden" name="channel" value={channel} />
            {cfg.fields.map((f) => (
              <div key={f.name}>
                <label htmlFor={f.name} className="label">{f.label}</label>
                <input
                  id={f.name}
                  name={f.name}
                  type={f.secret ? "password" : "text"}
                  inputMode={f.secret ? undefined : "numeric"}
                  required
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={f.placeholder}
                  className="input font-mono"
                />
                <p className="hint">{f.hint}</p>
              </div>
            ))}
            <div>
              <label htmlFor="assignedUserId" className="label">Responsible staff member</label>
              <select id="assignedUserId" name="assignedUserId" required defaultValue="" className="input">
                <option value="" disabled>Choose…</option>
                {staffOptions.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
              <p className="hint">Their assistant, profile and exception list are used for messages to this {cfg.accountNoun}.</p>
            </div>
            <div className="flex flex-wrap items-center gap-6">
              <SubmitButton pendingText="Checking with Meta…">Connect</SubmitButton>
              <Link href={base} className="text-sm font-semibold text-navy-700 hover:underline">Cancel</Link>
            </div>
          </ActionForm>
        </>
      ) : (
        <>
          <h2 className="text-2xl font-bold text-navy-900">{accounts.length ? `Connect another ${cfg.accountNoun}` : cfg.connectTitle}</h2>
          <form method="get" action={base} className="mt-5 space-y-4">
            <ModeRadio value="new" defaultChecked label={cfg.newOption.label} hint={cfg.newOption.hint} />
            <ModeRadio value="existing" label={cfg.existingOption.label} hint={cfg.existingOption.hint} />
            <button type="submit" className="btn btn-primary mt-2">Get Started</button>
          </form>
          {cfg.footnote ? <p className="mt-8 text-sm text-slate-600">{cfg.footnote}</p> : null}
        </>
      )}
    </SetupLayout>
  );
}

function ModeRadio({ value, label, hint, defaultChecked }: { value: string; label: string; hint: string; defaultChecked?: boolean }) {
  return (
    <label className="flex cursor-pointer gap-3">
      <input type="radio" name="mode" value={value} defaultChecked={defaultChecked} className="mt-1 size-4 accent-navy-900" />
      <span>
        <span className="block text-sm font-medium text-navy-900">{label}</span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
    </label>
  );
}
