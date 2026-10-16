import "server-only";
import { Types } from "mongoose";
import { connectDB } from "../db";
import { audit } from "../audit";
import { rateLimit } from "../rate-limit";
import { handleIncoming } from "../ai/pipeline";
import { normalizeIdentifier } from "../ai/exceptions";
import { getBusinessConnection, requireTelegramConfig, sendMessage, TelegramError } from "./api";
import { hashLinkCode } from "./link";
import type { TgBusinessConnection, TgMessage, TgUpdate } from "./types";
import { ChannelConnection, externalIdsOf } from "@/models/ChannelConnection";
import { Message } from "@/models/Message";
import { User } from "@/models/User";

type LeanConnection = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  status: string;
  externalIds?: Record<string, string>;
};

const ids = externalIdsOf;

export async function processUpdate(update: TgUpdate): Promise<void> {
  await connectDB();
  if (update.business_connection) return onBusinessConnection(update.business_connection);
  if (update.business_message) return onBusinessMessage(update.business_message);
  if (update.message) return onBotChatMessage(update.message);
  // edited / deleted business messages are ignored: we never re-reply.
}

// ---------------------------------------------------------------------------
// Messages sent to the bot itself – used only for the /start <code> link step.
// ---------------------------------------------------------------------------

async function onBotChatMessage(msg: TgMessage): Promise<void> {
  if (msg.chat.type !== "private" || !msg.from || msg.from.is_bot) return;
  if (!(await rateLimit(`tg:botchat:${msg.from.id}`, 10, 10 * 60))) return;

  const reply = (text: string) => sendMessage({ chatId: msg.chat.id, text }).catch(logSendError);
  const [command, code] = (msg.text ?? "").trim().split(/\s+/);

  if (command !== "/start" || !code) {
    await reply(
      "Hello! I'm the TradeEthiopia Staff Assistant bot.\n\nStaff: open the Staff Assistant app → Connected apps → Telegram and tap “Get my link” to connect your account.",
    );
    return;
  }

  const conn = await ChannelConnection.findOne({
    channel: "telegram",
    "externalIds.linkCodeHash": hashLinkCode(code),
  }).lean<LeanConnection>();
  const expiresAt = conn ? new Date(ids(conn).linkCodeExpiresAt ?? 0) : null;
  if (!conn || !expiresAt || expiresAt < new Date()) {
    await reply("This link is invalid or has expired. Please get a new one from the Staff Assistant app.");
    return;
  }

  const telegramUserId = String(msg.from.id);
  const other = await ChannelConnection.findOne({
    channel: "telegram",
    "externalIds.telegramUserId": telegramUserId,
    userId: { $ne: conn.userId },
  }).lean();
  if (other) {
    await reply("This Telegram account is already linked to another staff member. Please ask an administrator for help.");
    return;
  }

  await ChannelConnection.updateOne(
    { _id: conn._id },
    {
      $set: {
        "externalIds.telegramUserId": telegramUserId,
        "externalIds.telegramUsername": msg.from.username ?? "",
        status: "pending",
        statusNote: "Telegram account linked. Now add the bot under Telegram Business → Chatbots.",
      },
      $unset: { "externalIds.linkCodeHash": "", "externalIds.linkCodeExpiresAt": "", "externalIds.businessConnectionId": "" },
    },
  );
  const staff = await User.findById(conn.userId).lean();
  await audit(staff ? { id: String(staff._id), name: staff.name } : null, "telegram.link", { type: "user", id: String(conn.userId) }, `Telegram user ${telegramUserId}`);

  const { username } = await requireTelegramConfig();
  await reply(
    `Linked to ${staff?.name ?? "your staff account"} ✅\n\nLast step: open Telegram Settings → Telegram Business → Chatbots, enter @${username}, choose which chats it may answer, and allow it to reply to messages.`,
  );
  // If they added the bot before linking, findActiveConnection() picks that
  // connection up from Telegram when the first business message arrives.
}

// ---------------------------------------------------------------------------
// The staff member added, changed or removed the bot in Telegram Business.
// ---------------------------------------------------------------------------

async function onBusinessConnection(bc: TgBusinessConnection): Promise<void> {
  const conn = await ChannelConnection.findOne({
    channel: "telegram",
    "externalIds.telegramUserId": String(bc.user.id),
  }).lean<LeanConnection>();

  if (!conn) {
    if (bc.is_enabled) {
      await sendMessage({
        chatId: bc.user_chat_id,
        text: "Your Telegram account isn't linked to a staff account yet. Open the Staff Assistant app → Connected apps → Telegram, tap “Get my link” and press Start. Your connection will then switch on automatically.",
      }).catch(logSendError);
    }
    return;
  }

  const status = await applyBusinessConnection(conn, bc);
  const text =
    status === "active"
      ? "Your assistant is connected ✅ It will now reply to your Telegram chats (except contacts on your exception list)."
      : status === "error"
        ? "The bot is connected but can't reply yet. In Telegram Business → Chatbots, allow it to reply to messages."
        : "Your assistant has been disconnected from Telegram. It will no longer reply to your chats.";
  await sendMessage({ chatId: bc.user_chat_id, text }).catch(logSendError);
}

async function applyBusinessConnection(conn: LeanConnection, bc: TgBusinessConnection): Promise<"active" | "error" | "disconnected"> {
  const canReply = bc.rights?.can_reply ?? bc.can_reply ?? false;
  const status = !bc.is_enabled ? "disconnected" : canReply ? "active" : "error";
  const statusNote =
    status === "active"
      ? ""
      : status === "error"
        ? "The bot isn't allowed to reply. In Telegram Business → Chatbots, allow it to reply to messages."
        : "The bot was removed in Telegram Business settings.";

  await ChannelConnection.updateOne(
    { _id: conn._id },
    status === "disconnected"
      ? { $set: { status, statusNote }, $unset: { "externalIds.businessConnectionId": "" } }
      : { $set: { status, statusNote, "externalIds.businessConnectionId": bc.id } },
  );
  await audit(null, `telegram.${status}`, { type: "user", id: String(conn.userId) }, `business connection ${bc.id}`);
  return status;
}

/** Finds the active connection for a business message, recovering it from Telegram if we missed the business_connection update. */
async function findActiveConnection(businessConnectionId: string): Promise<LeanConnection | null> {
  const conn = await ChannelConnection.findOne({
    channel: "telegram",
    "externalIds.businessConnectionId": businessConnectionId,
  }).lean<LeanConnection>();
  if (conn) return conn.status === "active" ? conn : null;

  // Unknown connection: the staff member may have added the bot before linking.
  let bc: TgBusinessConnection;
  try {
    bc = await getBusinessConnection(businessConnectionId);
  } catch (err) {
    console.error("getBusinessConnection failed", err instanceof Error ? err.message : err);
    return null;
  }
  const owner = await ChannelConnection.findOne({
    channel: "telegram",
    "externalIds.telegramUserId": String(bc.user.id),
  }).lean<LeanConnection>();
  if (!owner) return null;
  const status = await applyBusinessConnection(owner, bc);
  return status === "active" ? { ...owner, status } : null;
}

// ---------------------------------------------------------------------------
// A message in one of the staff member's own Telegram chats.
// ---------------------------------------------------------------------------

async function onBusinessMessage(m: TgMessage): Promise<void> {
  const bcId = m.business_connection_id;
  // Personal assistant only: private 1-to-1 chats with people. Never groups,
  // channels, or messages from bots (including ones sent by a bot for you).
  if (!bcId || m.chat.type !== "private" || m.sender_business_bot || m.from?.is_bot) return;

  const conn = await findActiveConnection(bcId);
  if (!conn) return;

  // In a private chat the chat id is the other person's user id.
  const contactId = String(m.chat.id);
  const externalMessageId = `${bcId}:${m.chat.id}:${m.message_id}`;
  const text = m.text ?? m.caption ?? describeAttachment(m);

  // Written by the staff member themselves: keep it for conversation history.
  if (m.from && String(m.from.id) === ids(conn).telegramUserId) {
    await Message.create({
      userId: conn.userId,
      channel: "telegram",
      externalMessageId,
      from: normalizeIdentifier(contactId),
      fromName: chatName(m),
      text,
      direction: "out",
    }).catch((err) => {
      if ((err as { code?: number }).code !== 11000) throw err;
    });
    return;
  }

  // Protects the OpenAI budget if one contact floods the chat.
  if (!(await rateLimit(`tg:chat:${bcId}:${contactId}`, 20, 10 * 60))) {
    console.warn(`Telegram rate limit hit for connection ${bcId}, chat ${contactId}`);
    return;
  }

  const outcome = await handleIncoming(
    {
      userId: String(conn.userId),
      channel: "telegram",
      externalMessageId,
      senderIds: [contactId, m.from?.username ?? ""].filter(Boolean),
      senderName: chatName(m),
      text,
    },
    async (reply) => {
      await sendMessage({ chatId: m.chat.id, text: reply, businessConnectionId: bcId });
    },
  );

  if (outcome.status === "send-failed") {
    await audit(null, "telegram.send-failed", { type: "user", id: String(conn.userId) }, `chat ${contactId}`);
  }
}

function chatName(m: TgMessage): string {
  const u = m.from;
  const name = [u?.first_name ?? m.chat.first_name, u?.last_name ?? m.chat.last_name].filter(Boolean).join(" ");
  return name || (u?.username ? `@${u.username}` : "");
}

function describeAttachment(m: TgMessage): string {
  const kind = m.voice
    ? "a voice message"
    : m.video_note || m.video
      ? "a video"
      : m.photo
        ? "a photo"
        : m.document
          ? "a file"
          : m.sticker
            ? "a sticker"
            : m.audio
              ? "an audio file"
              : m.location
                ? "a location"
                : m.contact
                  ? "a contact card"
                  : "a message the assistant can't read";
  return `[The sender sent ${kind} with no text. The assistant cannot see its content.]`;
}

function logSendError(err: unknown) {
  console.error("Telegram send failed", err instanceof TelegramError ? err.message : err);
}
