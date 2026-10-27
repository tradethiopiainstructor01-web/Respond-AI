import "server-only";

// Minimal Gmail REST client: list new emails, read one, save a reply draft.

const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export class GmailError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function gmail<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new GmailError(body.error?.message ?? `Gmail error ${res.status}`, res.status);
  }
  return (await res.json()) as T;
}

export type GmailPart = {
  mimeType?: string;
  body?: { data?: string; size?: number };
  parts?: GmailPart[];
  headers?: { name: string; value: string }[];
};

export type GmailMessage = {
  id: string;
  threadId: string;
  labelIds?: string[];
  internalDate?: string;
  payload?: GmailPart;
};

/** New emails in the Primary tab since `afterSeconds` (Unix time), excluding ones the person sent. */
export async function listNewMessageIds(token: string, afterSeconds: number): Promise<string[]> {
  const q = `in:inbox category:primary -from:me after:${afterSeconds}`;
  const res = await gmail<{ messages?: { id: string }[] }>(token, `/messages?maxResults=25&q=${encodeURIComponent(q)}`);
  return (res.messages ?? []).map((m) => m.id);
}

export const getMessage = (token: string, id: string) => gmail<GmailMessage>(token, `/messages/${id}?format=full`);

export function header(m: GmailMessage, name: string): string {
  return m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}

/** "Abebe K <abebe@x.com>" → { name: "Abebe K", email: "abebe@x.com" } */
export function parseAddress(v: string): { name: string; email: string } {
  const m = v.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim(), email: m[2].trim().toLowerCase() };
  return { name: "", email: v.trim().toLowerCase() };
}

const decode = (data?: string) => (data ? Buffer.from(data, "base64url").toString("utf8") : "");

function findPart(part: GmailPart | undefined, mime: string): GmailPart | undefined {
  if (!part) return undefined;
  if (part.mimeType === mime && part.body?.data) return part;
  for (const p of part.parts ?? []) {
    const found = findPart(p, mime);
    if (found) return found;
  }
  return undefined;
}

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"');
}

/** The new text of an email: plain text (or HTML converted), without the quoted earlier conversation. */
export function bodyText(m: GmailMessage): string {
  const plain = findPart(m.payload, "text/plain");
  const html = plain ? undefined : findPart(m.payload, "text/html");
  let text = plain ? decode(plain.body?.data) : html ? htmlToText(decode(html.body?.data)) : "";

  // Cut the quoted history ("On Mon, … wrote:" and lines starting with ">").
  const cut = text.search(/\n\s*(On .{5,200} wrote:|From: .+\n(Sent|Date): |-{2,} ?Original Message ?-{2,})/i);
  if (cut > 0) text = text.slice(0, cut);
  text = text
    .split("\n")
    .filter((l) => !l.trimStart().startsWith(">"))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text.slice(0, 8000);
}

/** Newsletters, notifications and auto-replies we must never answer. */
export function isAutomated(m: GmailMessage, fromEmail: string): boolean {
  if (/(^|[._-])(no-?reply|do-?not-?reply|mailer-daemon|postmaster|notifications?|bounce)/i.test(fromEmail)) return true;
  const autoSubmitted = header(m, "Auto-Submitted");
  if (autoSubmitted && autoSubmitted.toLowerCase() !== "no") return true;
  if (/bulk|list|junk|auto_reply/i.test(header(m, "Precedence"))) return true;
  if (header(m, "List-Unsubscribe") || header(m, "List-Id")) return true;
  if (header(m, "X-Autoreply") || header(m, "X-Autorespond")) return true;
  return false;
}

/** Saves the reply as a draft in the same Gmail thread. */
export async function createReplyDraft(
  token: string,
  args: { threadId: string; to: string; subject: string; inReplyTo: string; references: string; text: string },
): Promise<void> {
  const subject = /^re:/i.test(args.subject) ? args.subject : `Re: ${args.subject}`;
  const encodedSubject = /^[\x20-\x7e]*$/.test(subject) ? subject : `=?UTF-8?B?${Buffer.from(subject, "utf8").toString("base64")}?=`;
  const mime = [
    `To: ${args.to}`,
    `Subject: ${encodedSubject}`,
    ...(args.inReplyTo ? [`In-Reply-To: ${args.inReplyTo}`, `References: ${[args.references, args.inReplyTo].filter(Boolean).join(" ")}`] : []),
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(args.text, "utf8").toString("base64"),
  ].join("\r\n");

  await gmail(token, "/drafts", {
    method: "POST",
    body: JSON.stringify({ message: { threadId: args.threadId, raw: Buffer.from(mime, "utf8").toString("base64url") } }),
  });
}
