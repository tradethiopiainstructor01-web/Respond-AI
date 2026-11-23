import "server-only";
import { Types } from "mongoose";
import { connectDB } from "../db";
import { getGlobalSettings } from "../settings";
import { findException, normalizeIdentifier } from "./exceptions";
import { generateReply, type GeneratedReply } from "./reply";
import { isPersonalUser } from "./mode";
import type { HistoryEntry, KnowledgeEntry, StaffContext } from "./prompt";
import type { Channel } from "../constants";
import { User } from "@/models/User";
import { Profile } from "@/models/Profile";
import { Knowledge } from "@/models/Knowledge";
import { Message } from "@/models/Message";

export type IncomingMessage = {
  userId: string; // staff member who owns the channel
  channel: Channel;
  externalMessageId: string;
  /** All identifiers we know for the sender (user id, username, email, phone…). The first is the primary one. */
  senderIds: string[];
  senderName: string;
  text: string;
};

const HISTORY_LIMIT = 10;
const MAX_TASKS_IN_PROMPT = 30;

async function loadStaffContext(userId: string) {
  await connectDB();
  const owner = new Types.ObjectId(userId);
  const [user, profile] = await Promise.all([User.findById(userId).lean(), Profile.findOne({ userId: owner }).lean()]);
  if (!user || !user.active) return null;

  // Personal use: only the person's own knowledge. Company mode: company knowledge + their own.
  const personal = isPersonalUser(user);
  const knowledge = await Knowledge.find(personal ? { ownerId: owner } : { $or: [{ ownerId: null }, { ownerId: owner }] })
    .sort({ category: 1, title: 1 })
    .lean();

  const staff: StaffContext = {
    personal,
    name: user.name,
    jobTitle: user.jobTitle,
    department: user.department,
    responsibilities: profile?.responsibilities ?? "",
    toneNotes: profile?.toneNotes ?? "",
    signature: profile?.signature ?? "",
    tasks: (profile?.currentTasks ?? [])
      .slice()
      .sort((a, b) => +b.updatedAt - +a.updatedAt)
      .slice(0, MAX_TASKS_IN_PROMPT)
      .map((t) => ({ title: t.title, status: t.status, notes: t.notes })),
  };
  const entries: KnowledgeEntry[] = knowledge.map((k) => ({
    title: k.title,
    category: k.category,
    content: k.content,
  }));
  return { user, staff, knowledge: entries };
}

async function loadHistory(userId: string, from: string, excludeId?: Types.ObjectId): Promise<HistoryEntry[]> {
  const docs = await Message.find({
    userId: new Types.ObjectId(userId),
    from,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  })
    .sort({ createdAt: -1 })
    .limit(HISTORY_LIMIT)
    .lean();

  const entries: HistoryEntry[] = [];
  for (const m of docs.reverse()) {
    if (m.direction === "out") {
      entries.push({ at: m.createdAt, author: "staff", text: m.text });
      continue;
    }
    entries.push({ at: m.createdAt, author: "sender", text: m.text });
    if (m.aiReply) entries.push({ at: m.createdAt, author: "staff", text: m.aiReply });
  }
  return entries;
}

// ---------------------------------------------------------------------------
// Dry run – used by the "Test my assistant" page. Nothing is saved or sent.
// ---------------------------------------------------------------------------

export type Preview = {
  globalAiEnabled: boolean;
  userAiEnabled: boolean;
  exception: { label: string; identifier: string } | null;
  result: GeneratedReply | null;
};

export async function previewIncoming(msg: Omit<IncomingMessage, "externalMessageId">): Promise<Preview> {
  const ctx = await loadStaffContext(msg.userId);
  if (!ctx) throw new Error("Staff member not found or inactive");
  const { aiEnabled: globalAiEnabled } = await getGlobalSettings();

  const exception = await findException(msg.userId, msg.channel, msg.senderIds);
  if (exception) {
    return { globalAiEnabled, userAiEnabled: ctx.user.aiEnabled, exception, result: null };
  }

  const from = normalizeIdentifier(msg.senderIds[0] ?? "");

  // Telegram welcome mode: show what would happen, without sending or saving anything.
  const settings = await getGlobalSettings();
  if (msg.channel === "telegram" && settings.telegramWelcome.enabled && !ctx.staff.personal) {
    const alreadyWelcomed = await Message.exists({ channel: "telegram", externalMessageId: welcomeMarkerId(msg.userId, from) });
    return {
      globalAiEnabled,
      userAiEnabled: ctx.user.aiEnabled,
      exception: null,
      result: alreadyWelcomed
        ? { reply: null, handledBy: "needs-human", reason: "This contact already got the welcome message. On Telegram the AI doesn't reply after that; you answer personally." }
        : { reply: settings.telegramWelcome.text, handledBy: "needs-human", reason: "First message from this contact on Telegram: the TradeEthiopia welcome message is sent. After that the AI doesn't reply; you answer personally." },
    };
  }

  const history = await loadHistory(msg.userId, from);
  // We still generate a preview when the assistant is paused, so staff can
  // try it out before switching it on. The page shows that it wouldn't send.
  const result = await generateReply({
    userId: msg.userId,
    knowledge: ctx.knowledge,
    staff: ctx.staff,
    channel: msg.channel,
    senderId: msg.senderIds[0] ?? "",
    senderName: msg.senderName,
    history,
    text: msg.text,
  });
  return { globalAiEnabled, userAiEnabled: ctx.user.aiEnabled, exception: null, result };
}

// ---------------------------------------------------------------------------
// Telegram welcome: each new contact of a TradeEthiopia staff account gets the
// company welcome message once; after that the AI doesn't reply on Telegram.
// ---------------------------------------------------------------------------

const welcomeMarkerId = (userId: string, from: string) => `welcome:${userId}:${from}`;

/** Whether the Telegram welcome rules apply to this person (company accounts only, when switched on). */
export async function telegramWelcomeFor(userId: string): Promise<{ applies: boolean; text: string }> {
  const [{ aiEnabled, telegramWelcome }, user] = await Promise.all([
    getGlobalSettings(),
    (async () => {
      await connectDB();
      return User.findById(userId, { jobTitle: 1, department: 1, aiEnabled: 1, active: 1 }).lean();
    })(),
  ]);
  const applies = Boolean(telegramWelcome.enabled && aiEnabled && user?.active && user.aiEnabled && !isPersonalUser(user));
  return { applies, text: telegramWelcome.text };
}

/**
 * Sends the welcome to this contact if they've never had it. The marker is saved
 * before sending (unique id), so two messages at once can't both trigger it.
 */
export async function sendTelegramWelcomeOnce(args: {
  userId: string;
  from: string;
  fromName: string;
  text: string;
  send: (text: string) => Promise<unknown>;
}): Promise<"sent" | "already" | "failed"> {
  const markerId = welcomeMarkerId(args.userId, args.from);
  try {
    await Message.create({
      userId: args.userId,
      channel: "telegram",
      externalMessageId: markerId,
      from: args.from,
      fromName: args.fromName,
      text: args.text,
      direction: "out",
    });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return "already";
    throw err;
  }
  try {
    await args.send(args.text);
    return "sent";
  } catch (err) {
    console.error("sending Telegram welcome failed", err);
    await Message.deleteOne({ channel: "telegram", externalMessageId: markerId }); // try again next time
    return "failed";
  }
}

// ---------------------------------------------------------------------------
// Live handling – used by channel webhooks / pollers (Phases 2–4).
// ---------------------------------------------------------------------------

export type HandleOutcome =
  | { status: "disabled" }
  | { status: "duplicate" }
  | { status: "skipped-exception" }
  | { status: "replied"; handledBy: "ai" | "needs-human" }
  | { status: "no-reply" }
  | { status: "send-failed" };

/**
 * Steps 1–8 of the reply logic. `send` delivers the reply on the original
 * channel; it is passed in so each channel can implement it.
 */
export async function handleIncoming(
  msg: IncomingMessage,
  send: (reply: string) => Promise<void>,
): Promise<HandleOutcome> {
  // 1–2. Owner exists and the assistant is switched on (globally and for them).
  const ctx = await loadStaffContext(msg.userId);
  if (!ctx) return { status: "disabled" };
  const settings = await getGlobalSettings();
  if (!settings.aiEnabled || !ctx.user.aiEnabled) return { status: "disabled" };

  // 3. Deduplicate: the unique index on (channel, externalMessageId) makes
  //    this insert fail if we've already seen the message.
  const from = normalizeIdentifier(msg.senderIds[0] ?? "");
  let doc;
  try {
    doc = await Message.create({
      userId: msg.userId,
      channel: msg.channel,
      externalMessageId: msg.externalMessageId,
      from,
      fromName: msg.senderName,
      text: msg.text,
      direction: "in",
    });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return { status: "duplicate" };
    throw err;
  }

  // 4. Exception list: save, never reply.
  if (await findException(msg.userId, msg.channel, msg.senderIds)) {
    await Message.updateOne({ _id: doc._id }, { handledBy: "skipped-exception" });
    return { status: "skipped-exception" };
  }

  // Telegram welcome mode (company accounts): welcome once, then no AI replies.
  if (msg.channel === "telegram" && settings.telegramWelcome.enabled && !ctx.staff.personal) {
    const result = await sendTelegramWelcomeOnce({
      userId: msg.userId,
      from,
      fromName: msg.senderName,
      text: settings.telegramWelcome.text,
      send,
    });
    const note =
      result === "sent"
        ? "First message from this contact: the TradeEthiopia welcome message was sent. AI replies are off on Telegram; please answer personally."
        : result === "failed"
          ? "The welcome message couldn't be sent. Please answer personally."
          : "This contact already received the welcome message. AI replies are off on Telegram; please answer personally.";
    await Message.updateOne(
      { _id: doc._id },
      { handledBy: "needs-human", note, aiReply: result === "sent" ? settings.telegramWelcome.text : "" },
    );
    return result === "sent" ? { status: "replied", handledBy: "needs-human" } : result === "failed" ? { status: "send-failed" } : { status: "no-reply" };
  }

  // 5–7. Build the prompt and ask the AI. Unsure → the AI's own "let me
  //      check" reply; AI unavailable → no reply at all, only a flag.
  const history = await loadHistory(msg.userId, from, doc._id);
  const result = await generateReply({
    userId: msg.userId,
    knowledge: ctx.knowledge,
    staff: ctx.staff,
    channel: msg.channel,
    senderId: msg.senderIds[0] ?? "",
    senderName: msg.senderName,
    history,
    text: msg.text,
  });

  if (result.reply === null) {
    await Message.updateOne({ _id: doc._id }, { handledBy: "needs-human", note: result.reason ?? "" });
    return { status: "no-reply" };
  }

  // 8. Send on the same channel and save.
  try {
    await send(result.reply);
  } catch (err) {
    console.error("sending reply failed", err);
    await Message.updateOne({ _id: doc._id }, { handledBy: "needs-human", note: "The reply couldn't be sent on this channel." });
    return { status: "send-failed" };
  }
  await Message.updateOne(
    { _id: doc._id },
    { handledBy: result.handledBy, aiReply: result.reply, note: result.handledBy === "needs-human" ? (result.reason ?? "") : "" },
  );
  return { status: "replied", handledBy: result.handledBy };
}
