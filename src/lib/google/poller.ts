import "server-only";
import { Types } from "mongoose";
import { connectDB } from "../db";
import { decrypt, encrypt } from "../crypto";
import { audit } from "../audit";
import { handleIncoming } from "../ai/pipeline";
import { refreshAccessToken, GoogleAuthError } from "./oauth";
import { bodyText, createReplyDraft, getMessage, GmailError, header, isAutomated, listNewMessageIds, parseAddress } from "./gmail";
import { ChannelConnection, externalIdsOf } from "@/models/ChannelConnection";
import { Message } from "@/models/Message";

// Checks every connected Gmail once a minute (the server runs 24/7 on Railway).
// New Primary-tab emails go through the normal reply pipeline; the AI's reply
// is saved as a Gmail draft in the same thread for the person to check and send.

const EVERY_MS = 60_000;
const state = globalThis as unknown as { _gmailPoller?: NodeJS.Timeout; _gmailRunning?: boolean };

type Conn = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  externalIds?: unknown;
  encryptedAccessToken?: string | null;
  encryptedRefreshToken?: string | null;
};

export function startGmailPoller() {
  if (state._gmailPoller) return;
  state._gmailPoller = setInterval(() => void pollGmailOnce(), EVERY_MS);
  state._gmailPoller.unref?.();
}

export async function pollGmailOnce(): Promise<void> {
  if (state._gmailRunning) return; // the previous round is still busy
  state._gmailRunning = true;
  try {
    await connectDB();
    const conns = await ChannelConnection.find({ channel: "email", "externalIds.provider": "gmail", status: "active" })
      .select("+encryptedAccessToken +encryptedRefreshToken")
      .lean<Conn[]>();
    for (const c of conns) {
      try {
        await pollConnection(c);
      } catch (err) {
        console.error(`Gmail poll failed for ${externalIdsOf(c).email}:`, err instanceof Error ? err.message : err);
      }
    }
  } finally {
    state._gmailRunning = false;
  }
}

/** A valid access token, refreshed when it's about to expire. Null if the person must reconnect. */
async function accessTokenFor(c: Conn): Promise<string | null> {
  const ext = externalIdsOf(c);
  const expiresAt = Number(ext.accessTokenExpiresAt ?? 0);
  if (c.encryptedAccessToken && expiresAt - Date.now() > 2 * 60_000) return decrypt(c.encryptedAccessToken);
  if (!c.encryptedRefreshToken) return markExpired(c, "No Google sign-in saved. Please reconnect Gmail.");

  try {
    const t = await refreshAccessToken(decrypt(c.encryptedRefreshToken));
    await ChannelConnection.updateOne(
      { _id: c._id },
      {
        $set: {
          encryptedAccessToken: encrypt(t.access_token),
          "externalIds.accessTokenExpiresAt": String(Date.now() + t.expires_in * 1000),
        },
      },
    );
    return t.access_token;
  } catch (err) {
    if (err instanceof GoogleAuthError && err.code === "invalid_grant") {
      return markExpired(c, "Your Google sign-in has expired or was removed. Please reconnect Gmail.");
    }
    throw err;
  }
}

async function markExpired(c: Conn, note: string): Promise<null> {
  await ChannelConnection.updateOne({ _id: c._id }, { $set: { status: "error", statusNote: note } });
  await audit(null, "gmail.sign-in-expired", { type: "user", id: String(c.userId) }, externalIdsOf(c).email ?? "");
  return null;
}

async function pollConnection(c: Conn): Promise<void> {
  const token = await accessTokenFor(c);
  if (!token) return;

  const ext = externalIdsOf(c);
  const own = (ext.email ?? "").toLowerCase();
  const startedAt = Math.floor(Date.now() / 1000);
  // Overlap by a minute; already-handled emails are skipped by their id.
  const after = Number(ext.lastCheckedAt ?? ext.connectedAt ?? startedAt) - 60;

  let ids: string[];
  try {
    ids = await listNewMessageIds(token, after);
  } catch (err) {
    if (err instanceof GmailError && (err.status === 401 || err.status === 403)) {
      await markExpired(c, `Gmail refused access (${err.message}). Please reconnect Gmail.`);
      return;
    }
    throw err;
  }

  for (const id of ids.reverse()) {
    const externalMessageId = `gmail:${id}`;
    if (await Message.exists({ channel: "email", externalMessageId })) continue;

    const m = await getMessage(token, id);
    const from = parseAddress(header(m, "From"));
    if (!from.email || from.email === own) continue;
    if (isAutomated(m, from.email)) continue; // newsletters, no-reply, auto-replies: never answered

    const subject = header(m, "Subject") || "(no subject)";
    const text = `Subject: ${subject}\n\n${bodyText(m) || "(empty email)"}`;

    await handleIncoming(
      { userId: String(c.userId), channel: "email", externalMessageId, senderIds: [from.email], senderName: from.name, text },
      async (reply) => {
        await createReplyDraft(token, {
          threadId: m.threadId,
          to: header(m, "Reply-To") || header(m, "From"),
          subject,
          inReplyTo: header(m, "Message-ID") || header(m, "Message-Id"),
          references: header(m, "References"),
          text: reply,
        });
      },
    );
  }

  await ChannelConnection.updateOne({ _id: c._id }, { $set: { "externalIds.lastCheckedAt": String(startedAt) } });
}
