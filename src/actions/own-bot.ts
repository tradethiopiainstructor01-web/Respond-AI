"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";
import { requireAdmin, requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { appUrl } from "@/lib/app-url";
import { callWithToken, deleteWebhook, getTelegramConfig, setWebhookWith, TelegramError } from "@/lib/telegram/api";
import type { TgUser } from "@/lib/telegram/types";
import { objectId, type ActionState } from "@/lib/validation";
import { ChannelConnection, externalIdsOf } from "@/models/ChannelConnection";

// Each staff member connects their own Telegram bot. Customers can message
// that bot directly (no Premium needed), and the owner can also use it as a
// Telegram Business chatbot (needs Premium).

const TOKEN_FORMAT = /^\d{5,}:[A-Za-z0-9_-]{30,}$/;
const webhookPath = (connectionId: string) => `/api/telegram/bot/${connectionId}`;
const PAGE = "/connections/telegram";

async function registerWebhook(connectionId: string, token: string, secret: string): Promise<"ok" | "not-https" | "failed"> {
  const url = `${await appUrl()}${webhookPath(connectionId)}`;
  if (!url.startsWith("https://")) return "not-https";
  try {
    await setWebhookWith(token, url, secret);
    return "ok";
  } catch (err) {
    console.error("own bot setWebhook failed", (err as Error).message);
    return "failed";
  }
}

function webhookStatus(result: "ok" | "not-https" | "failed") {
  return result === "ok"
    ? { status: "active", statusNote: "" }
    : {
        status: "pending",
        statusNote:
          result === "not-https"
            ? "Saved. Open the app's live (https) address and press “Activate bot” to switch it on."
            : "Saved, but Telegram couldn't be reached. Press “Activate bot” to try again.",
      };
}

export async function connectOwnBotAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const token = String(formData.get("token") ?? "").trim();
  if (!TOKEN_FORMAT.test(token)) {
    return { ok: false, message: "That doesn't look like a bot token. It should look like 123456789:AAH…, copied from @BotFather." };
  }

  let bot: TgUser & { can_connect_to_business?: boolean };
  try {
    bot = await callWithToken(token, "getMe");
  } catch (err) {
    return {
      ok: false,
      message: err instanceof TelegramError && err.code === 401 ? "Telegram rejected this token. Copy it again from @BotFather." : (err as Error).message,
    };
  }

  const botId = String(bot.id);
  const company = await getTelegramConfig();
  if (company && company.token.split(":")[0] === botId) {
    return { ok: false, message: "That's the company bot. Please create your own bot with @BotFather." };
  }

  await connectDB();
  const userId = new Types.ObjectId(user.id);
  const takenByOther = await ChannelConnection.exists({ channel: "telegram", "externalIds.botId": botId, userId: { $ne: userId } });
  if (takenByOther) return { ok: false, message: `@${bot.username} is already connected by another staff member.` };

  // Replaces any earlier Telegram setup for this person (one bot each).
  const previous = await ChannelConnection.findOne({ userId, channel: "telegram" }).select("+encryptedAccessToken").lean();
  if (previous?.encryptedAccessToken && externalIdsOf(previous).botId !== botId) {
    await deleteWebhook(decrypt(previous.encryptedAccessToken)).catch(() => undefined);
  }

  const secret = randomBytes(32).toString("hex");
  const doc = await ChannelConnection.findOneAndUpdate(
    { userId, channel: "telegram" },
    {
      $set: {
        externalIds: {
          kind: "own",
          botId,
          botUsername: bot.username ?? "",
          botName: bot.first_name,
          businessMode: bot.can_connect_to_business ? "on" : "off",
        },
        encryptedAccessToken: encrypt(token),
        encryptedSecret: encrypt(secret),
        status: "pending",
        statusNote: "",
      },
    },
    { upsert: true, returnDocument: "after" },
  );
  const webhook = await registerWebhook(String(doc._id), token, secret);
  await ChannelConnection.updateOne({ _id: doc._id }, { $set: webhookStatus(webhook) });
  await audit(user, "telegram.own-bot-connected", { type: "user", id: user.id }, `@${bot.username}`);

  revalidatePath("/connections", "layout");
  revalidatePath("/admin/telegram");
  redirect(`${PAGE}?bot=connected&username=${encodeURIComponent(bot.username ?? "")}&webhook=${webhook}`);
}

/** Re-registers the webhook, e.g. after connecting the bot on localhost. */
export async function activateOwnBotAction(): Promise<ActionState> {
  const user = await requireUser();
  await connectDB();
  const conn = await ChannelConnection.findOne({ userId: new Types.ObjectId(user.id), channel: "telegram", "externalIds.kind": "own" })
    .select("+encryptedAccessToken +encryptedSecret")
    .lean();
  if (!conn?.encryptedAccessToken || !conn.encryptedSecret) return { ok: false, message: "Connect your bot first." };

  const result = await registerWebhook(String(conn._id), decrypt(conn.encryptedAccessToken), decrypt(conn.encryptedSecret));
  const next = webhookStatus(result);
  await ChannelConnection.updateOne({ _id: conn._id }, { $set: next });
  revalidatePath(PAGE);
  revalidatePath("/connections");
  return result === "ok" ? { ok: true, message: "Your bot is live ✅" } : { ok: false, message: next.statusNote };
}

async function removeOwnBot(filter: { _id: Types.ObjectId } | { userId: Types.ObjectId }) {
  const conn = await ChannelConnection.findOne({ ...filter, channel: "telegram", "externalIds.kind": "own" }).select("+encryptedAccessToken").lean();
  if (!conn) return null;
  if (conn.encryptedAccessToken) await deleteWebhook(decrypt(conn.encryptedAccessToken)).catch(() => undefined);
  await ChannelConnection.deleteOne({ _id: conn._id });
  return conn;
}

export async function disconnectOwnBotAction(): Promise<ActionState> {
  const user = await requireUser();
  await connectDB();
  const removed = await removeOwnBot({ userId: new Types.ObjectId(user.id) });
  if (!removed) return { ok: false, message: "No bot connected." };
  await audit(user, "telegram.own-bot-disconnected", { type: "user", id: user.id }, `@${externalIdsOf(removed).botUsername}`);
  revalidatePath("/connections", "layout");
  revalidatePath("/admin/telegram");
  return {
    ok: true,
    message: "Bot disconnected. If you used it in Telegram Business, also remove it under Settings → Telegram Business → Chatbots.",
  };
}

export async function adminDisconnectOwnBotAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = objectId.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "Invalid bot." };

  await connectDB();
  const removed = await removeOwnBot({ _id: new Types.ObjectId(id.data) });
  if (!removed) return { ok: false, message: "Bot not found." };
  await audit(admin, "telegram.own-bot-removed-by-admin", { type: "user", id: String(removed.userId) }, `@${externalIdsOf(removed).botUsername}`);
  revalidatePath("/admin/telegram");
  return { ok: true, message: "Bot disconnected." };
}
