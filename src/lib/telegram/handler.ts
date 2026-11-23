import "server-only";
import { Types } from "mongoose";
import { connectDB } from "../db";
import { audit } from "../audit";
import { rateLimit } from "../rate-limit";
import { handleIncoming, sendTelegramWelcomeOnce, telegramWelcomeFor } from "../ai/pipeline";
import { normalizeIdentifier } from "../ai/exceptions";
import { getBusinessConnectionWith, requireTelegramConfig, sendMessageWith, TelegramError } from "./api";
import { hashLinkCode } from "./link";
import { buildWelcome } from "../ai/welcome";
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

/**
 * Which bot an update arrived on.
 * - The company bot (admins): Telegram Business only; staff link by /start code.
 * - A staff member's own bot: customers can message the bot directly, and the
 *   owner can also use it in Telegram Business mode (needs Premium).
 */
export type BotCtx =
  | { kind: "company"; token: string; username: string }
  | { kind: "own"; token: string; username: string; connectionId: Types.ObjectId; userId: Types.ObjectId };

/** Restricts connection lookups to the connections that belong to this bot. */
function scope(bot: BotCtx): { channel: "telegram"; _id?: Types.ObjectId; "externalIds.kind"?: { $ne: string } } {
  return bot.kind === "own"
    ? { _id: bot.connectionId, channel: "telegram" }
    : { channel: "telegram", "externalIds.kind": { $ne: "own" } };
}

export async function processCompanyUpdate(update: TgUpdate): Promise<void> {
  const { token, username } = await requireTelegramConfig();
  return processUpdate(update, { kind: "company", token, username });
}

export async function processUpdate(update: TgUpdate, bot: BotCtx): Promise<void> {
  await connectDB();
  if (update.business_connection) return onBusinessConnection(update.business_connection, bot);
  if (update.business_message) return onBusinessMessage(update.business_message, bot);
  if (update.message) return onBotChatMessage(update.message, bot);
  // edited / deleted business messages are ignored: we never re-reply.
}

// ---------------------------------------------------------------------------
// Messages sent to the bot itself: the /start <code> link step, and — for a
// staff member's own bot — customers chatting with the bot directly.
// ---------------------------------------------------------------------------

async function onBotChatMessage(msg: TgMessage, bot: BotCtx): Promise<void> {
  if (msg.chat.type !== "private" || !msg.from || msg.from.is_bot) return;

  const reply = (text: string) => sendMessageWith(bot.token, { chatId: msg.chat.id, text }).catch(logSendError);
  const [command, code] = (msg.text ?? "").trim().split(/\s+/);

  if (command === "/start" && code) {
    if (!(await rateLimit(`tg:link:${bot.username}:${msg.from.id}`, 10, 10 * 60))) return;
    return linkOwner(msg, code, bot, reply);
  }

  if (bot.kind === "company") {
    if (!(await rateLimit(`tg:botchat:${msg.from.id}`, 10, 10 * 60))) return;
    await reply(
      "Hello! I'm the TradeEthiopia Staff Assistant bot.\n\nStaff: open the Staff Assistant app → Connected apps → Telegram to connect your account.",
    );
    return;
  }

  // A staff member's own bot.
  const conn = await ChannelConnection.findOne(scope(bot)).lean<LeanConnection>();
  if (!conn) return;

  if (String(msg.from.id) === ids(conn).telegramUserId) {
    await reply(
      `This is your assistant bot. When customers message @${bot.username}, it replies for you.\n\nTo try it, message the bot from another Telegram account, or use “Test my assistant” in the app.`,
    );
    return;
  }

  if (command === "/start") {
    // Company accounts with the Telegram welcome switched on: send it once (never again).
    const tw = await telegramWelcomeFor(String(conn.userId));
    if (tw.applies) {
      await sendTelegramWelcomeOnce({
        userId: String(conn.userId),
        from: normalizeIdentifier(String(msg.chat.id)),
        fromName: chatName(msg),
        text: tw.text,
        // Not `reply`: that hides errors, and a failed welcome must be retried later.
        send: (text) => sendMessageWith(bot.token, { chatId: msg.chat.id, text }),
      });
      return;
    }

    const welcome = await buildWelcome(conn.userId);
    await reply(welcome);
    // Saved as the start of the conversation, so the AI won't introduce itself again.
    await Message.create({
      userId: conn.userId,
      channel: "telegram",
      externalMessageId: `bot${ids(conn).botId}:${msg.chat.id}:${msg.message_id}:welcome`,
      from: normalizeIdentifier(String(msg.chat.id)),
      fromName: chatName(msg),
      text: welcome,
      direction: "out",
    }).catch((err) => {
      if ((err as { code?: number }).code !== 11000) throw err;
    });
    return;
  }

  await answerCustomer(msg, bot, conn, {
    externalMessageId: `bot${ids(conn).botId}:${msg.chat.id}:${msg.message_id}`,
    rateKey: `tg:direct:${ids(conn).botId}:${msg.chat.id}`,
  });
}

async function linkOwner(msg: TgMessage, code: string, bot: BotCtx, reply: (text: string) => Promise<unknown>) {
  if (!msg.from) return;
  const conn = await ChannelConnection.findOne({ ...scope(bot), "externalIds.linkCodeHash": hashLinkCode(code) }).lean<LeanConnection>();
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

  const own = bot.kind === "own";
  await ChannelConnection.updateOne(
    { _id: conn._id },
    {
      $set: {
        "externalIds.telegramUserId": telegramUserId,
        "externalIds.telegramUsername": msg.from.username ?? "",
        ...(own ? {} : { status: "pending", statusNote: "Telegram account linked. Now add the bot under Telegram Business → Chatbots." }),
      },
      $unset: { "externalIds.linkCodeHash": "", "externalIds.linkCodeExpiresAt": "", "externalIds.businessConnectionId": "" },
    },
  );
  const staff = await User.findById(conn.userId).lean();
  await audit(staff ? { id: String(staff._id), name: staff.name } : null, "telegram.link", { type: "user", id: String(conn.userId) }, `Telegram user ${telegramUserId} on @${bot.username}`);

  await reply(
    `Linked to ${staff?.name ?? "your staff account"} ✅\n\nTo also let @${bot.username} reply from your personal account (Telegram Premium): Settings → Telegram Business → Chatbots → enter @${bot.username} → allow it to reply to messages.`,
  );
}

// ---------------------------------------------------------------------------
// Telegram Business: the owner added, changed or removed the bot as a chatbot.
// ---------------------------------------------------------------------------

async function onBusinessConnection(bc: TgBusinessConnection, bot: BotCtx): Promise<void> {
  const conn = await ChannelConnection.findOne({ ...scope(bot), "externalIds.telegramUserId": String(bc.user.id) }).lean<LeanConnection>();
  const notify = (text: string) => sendMessageWith(bot.token, { chatId: bc.user_chat_id, text }).catch(logSendError);

  if (!conn) {
    if (bc.is_enabled) {
      await notify(
        bot.kind === "own"
          ? `@${bot.username} belongs to a TradeEthiopia staff member and can only be used by them. If this is your bot, link your Telegram account first in the Staff Assistant app → Connected apps → Telegram.`
          : "Your Telegram account isn't linked to a staff account yet. Open the Staff Assistant app → Connected apps → Telegram and follow the steps. Your connection will then switch on automatically.",
      );
    }
    return;
  }

  const status = await applyBusinessConnection(conn, bc, bot);
  await notify(
    status === "active"
      ? "Telegram Business is connected ✅ The assistant will now also reply to your private chats (except contacts on your exception list)."
      : status === "error"
        ? "The bot is connected but can't reply yet. In Telegram Business → Chatbots, allow it to reply to messages."
        : "The assistant was removed from your Telegram Business chats.",
  );
}

async function applyBusinessConnection(conn: LeanConnection, bc: TgBusinessConnection, bot: BotCtx): Promise<"active" | "error" | "disconnected"> {
  const canReply = bc.rights?.can_reply ?? bc.can_reply ?? false;
  const status = !bc.is_enabled ? "disconnected" : canReply ? "active" : "error";

  if (bot.kind === "own") {
    // An own bot stays live for direct chats; Business mode is tracked separately.
    await ChannelConnection.updateOne(
      { _id: conn._id },
      status === "disconnected"
        ? { $set: { "externalIds.businessStatus": status }, $unset: { "externalIds.businessConnectionId": "" } }
        : { $set: { "externalIds.businessStatus": status, "externalIds.businessConnectionId": bc.id } },
    );
  } else {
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
  }
  await audit(null, `telegram.business-${status}`, { type: "user", id: String(conn.userId) }, `@${bot.username}, business connection ${bc.id}`);
  return status;
}

const businessActive = (conn: LeanConnection, bot: BotCtx) =>
  bot.kind === "own" ? ids(conn).businessStatus === "active" : conn.status === "active";

/** Finds the connection for a business message, recovering it from Telegram if we missed the business_connection update. */
async function findBusinessConnection(businessConnectionId: string, bot: BotCtx): Promise<LeanConnection | null> {
  const conn = await ChannelConnection.findOne({ ...scope(bot), "externalIds.businessConnectionId": businessConnectionId }).lean<LeanConnection>();
  if (conn) return businessActive(conn, bot) ? conn : null;

  let bc: TgBusinessConnection;
  try {
    bc = await getBusinessConnectionWith(bot.token, businessConnectionId);
  } catch (err) {
    console.error("getBusinessConnection failed", err instanceof Error ? err.message : err);
    return null;
  }
  const owner = await ChannelConnection.findOne({ ...scope(bot), "externalIds.telegramUserId": String(bc.user.id) }).lean<LeanConnection>();
  if (!owner) return null;
  return (await applyBusinessConnection(owner, bc, bot)) === "active" ? owner : null;
}

// ---------------------------------------------------------------------------
// A message in one of the owner's own private chats (Telegram Business).
// ---------------------------------------------------------------------------

async function onBusinessMessage(m: TgMessage, bot: BotCtx): Promise<void> {
  const bcId = m.business_connection_id;
  // Personal assistant only: private 1-to-1 chats with people. Never groups,
  // channels, or messages from bots (including ones sent by a bot for you).
  if (!bcId || m.chat.type !== "private" || m.sender_business_bot || m.from?.is_bot) return;

  const conn = await findBusinessConnection(bcId, bot);
  if (!conn) return;

  const externalMessageId = `${bcId}:${m.chat.id}:${m.message_id}`;

  // Written by the owner themselves: keep it for conversation history.
  if (m.from && String(m.from.id) === ids(conn).telegramUserId) {
    await Message.create({
      userId: conn.userId,
      channel: "telegram",
      externalMessageId,
      from: normalizeIdentifier(String(m.chat.id)),
      fromName: chatName(m),
      text: m.text ?? m.caption ?? describeAttachment(m),
      direction: "out",
    }).catch((err) => {
      if ((err as { code?: number }).code !== 11000) throw err;
    });
    return;
  }

  await answerCustomer(m, bot, conn, { externalMessageId, rateKey: `tg:chat:${bcId}:${m.chat.id}`, businessConnectionId: bcId });
}

/** Runs the normal reply pipeline for a customer's message and sends the answer back on the same bot. */
async function answerCustomer(
  m: TgMessage,
  bot: BotCtx,
  conn: LeanConnection,
  opts: { externalMessageId: string; rateKey: string; businessConnectionId?: string },
) {
  // Protects the AI budget if one contact floods the chat.
  if (!(await rateLimit(opts.rateKey, 20, 10 * 60))) {
    console.warn(`Telegram rate limit hit: ${opts.rateKey}`);
    return;
  }

  // In a private chat the chat id is the other person's user id.
  const contactId = String(m.chat.id);
  const outcome = await handleIncoming(
    {
      userId: String(conn.userId),
      channel: "telegram",
      externalMessageId: opts.externalMessageId,
      senderIds: [contactId, m.from?.username ?? ""].filter(Boolean),
      senderName: chatName(m),
      text: m.text ?? m.caption ?? describeAttachment(m),
    },
    async (reply) => {
      await sendMessageWith(bot.token, { chatId: m.chat.id, text: reply, businessConnectionId: opts.businessConnectionId });
    },
  );

  if (outcome.status === "send-failed") {
    await audit(null, "telegram.send-failed", { type: "user", id: String(conn.userId) }, `@${bot.username}, chat ${contactId}`);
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
