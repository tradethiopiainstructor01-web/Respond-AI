"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { requireAdmin, requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { appUrl } from "@/lib/app-url";
import {
  callWithToken,
  clearTelegramConfigCache,
  deleteWebhook,
  getTelegramConfig,
  requireTelegramConfig,
  setWebhook,
  TelegramError,
  WEBHOOK_PATH,
} from "@/lib/telegram/api";
import type { TgUser } from "@/lib/telegram/types";
import { LINK_CODE_TTL_MINUTES, newLinkCode } from "@/lib/telegram/link";
import type { ActionState } from "@/lib/validation";
import { ChannelConnection, externalIdsOf } from "@/models/ChannelConnection";
import { CompanyChannel } from "@/models/CompanyChannel";

// ---------------------------------------------------------------------------
// Staff: link their own Telegram account
// ---------------------------------------------------------------------------

export type LinkState = { ok: false; message: string } | { ok: true; message: string; link: string } | null;

export async function getTelegramLinkAction(): Promise<LinkState> {
  const user = await requireUser();
  await connectDB();
  const { code, hash, expiresAt } = newLinkCode();
  const message = `Open this link on the phone or computer where you use Telegram, then press Start. It works once and expires in ${LINK_CODE_TTL_MINUTES} minutes.`;

  // Staff with their own bot link their Telegram account through that bot.
  const own = await ChannelConnection.findOne({ userId: new Types.ObjectId(user.id), channel: "telegram", "externalIds.kind": "own" }).lean();
  if (own) {
    await ChannelConnection.updateOne(
      { _id: own._id },
      { $set: { "externalIds.linkCodeHash": hash, "externalIds.linkCodeExpiresAt": expiresAt.toISOString() } },
    );
    await audit(user, "telegram.link-requested", { type: "user", id: user.id }, "own bot");
    return { ok: true, message, link: `https://t.me/${externalIdsOf(own).botUsername}?start=${code}` };
  }

  // The company bot is for admins only; staff connect their own bot.
  if (user.role !== "admin") return { ok: false, message: "Connect your own bot first." };
  const config = await getTelegramConfig();
  if (!config) return { ok: false, message: "The company bot isn't set up yet." };

  await ChannelConnection.updateOne(
    { userId: new Types.ObjectId(user.id), channel: "telegram" },
    {
      $set: { "externalIds.linkCodeHash": hash, "externalIds.linkCodeExpiresAt": expiresAt.toISOString() },
      $setOnInsert: { status: "pending", statusNote: "Waiting for you to open the link in Telegram." },
    },
    { upsert: true },
  );
  await audit(user, "telegram.link-requested", { type: "user", id: user.id });

  return { ok: true, message, link: `https://t.me/${config.username}?start=${code}` };
}

export async function disconnectTelegramAction(): Promise<ActionState> {
  const user = await requireUser();
  await connectDB();
  await ChannelConnection.updateOne(
    // Company-bot link only; a staff member's own bot is managed separately.
    { userId: new Types.ObjectId(user.id), channel: "telegram", "externalIds.kind": { $ne: "own" } },
    {
      $set: { status: "disconnected", statusNote: "Disconnected from the app." },
      $unset: {
        "externalIds.businessConnectionId": "",
        "externalIds.telegramUserId": "",
        "externalIds.telegramUsername": "",
        "externalIds.linkCodeHash": "",
        "externalIds.linkCodeExpiresAt": "",
      },
    },
  );
  await audit(user, "telegram.disconnect", { type: "user", id: user.id });
  revalidatePath("/connections");
  revalidatePath("/connections/telegram");
  return {
    ok: true,
    message: "Disconnected. Also remove the bot in Telegram → Settings → Telegram Business → Chatbots.",
  };
}

// ---------------------------------------------------------------------------
// Admin: the company bot
// ---------------------------------------------------------------------------

const TOKEN_FORMAT = /^\d{5,}:[A-Za-z0-9_-]{30,}$/;

export async function connectTelegramBotAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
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
  if (bot.can_connect_to_business === false) {
    return {
      ok: false,
      message: `@${bot.username} doesn't have Business Mode on. In @BotFather: /mybots → @${bot.username} → Bot Settings → Business Mode → Turn on. Then try again.`,
    };
  }

  await connectDB();
  const previous = await CompanyChannel.findOne({ channel: "telegram" }).lean();
  const secret = randomBytes(32).toString("hex");
  await CompanyChannel.updateOne(
    { channel: "telegram" },
    {
      $set: {
        name: bot.first_name,
        externalIds: { botId: String(bot.id), username: bot.username ?? "" },
        encryptedToken: encrypt(token),
        encryptedSecret: encrypt(secret),
        status: "active",
        statusNote: "",
        createdBy: new Types.ObjectId(admin.id),
      },
    },
    { upsert: true },
  );
  clearTelegramConfigCache();
  await audit(admin, previous ? "telegram.bot-replaced" : "telegram.bot-connected", { type: "settings", id: "telegram" }, `@${bot.username}`);

  // Point Telegram at this app straight away when we can.
  const url = `${await appUrl()}${WEBHOOK_PATH}`;
  let webhook: "ok" | "not-https" | "failed" = "not-https";
  if (url.startsWith("https://")) {
    try {
      await setWebhook(url);
      webhook = "ok";
    } catch (err) {
      console.error("setWebhook after connecting bot failed", (err as Error).message);
      webhook = "failed";
    }
  }

  revalidatePath("/connections", "layout");
  revalidatePath("/admin/telegram");
  const returnTo = formData.get("returnTo") === "/admin/telegram" ? "/admin/telegram" : "/connections/telegram";
  redirect(`${returnTo}?bot=connected&username=${encodeURIComponent(bot.username ?? "")}&webhook=${webhook}`);
}

export async function disconnectTelegramBotAction(): Promise<ActionState> {
  const admin = await requireAdmin();
  await connectDB();
  const doc = await CompanyChannel.findOne({ channel: "telegram" }).select("+encryptedToken").lean();
  if (!doc) return { ok: false, message: "No bot was added in the dashboard." };

  try {
    const config = await requireTelegramConfig();
    await deleteWebhook(config.token);
  } catch {
    // The token may already be revoked; removing it here still matters.
  }
  await CompanyChannel.deleteOne({ _id: doc._id });
  clearTelegramConfigCache();
  await ChannelConnection.updateMany(
    // Only links to the company bot; staff members' own bots keep working.
    { channel: "telegram", "externalIds.kind": { $ne: "own" }, status: { $in: ["active", "error"] } },
    { $set: { status: "disconnected", statusNote: "The company bot was removed by an administrator." } },
  );
  await audit(admin, "telegram.bot-disconnected", { type: "settings", id: "telegram" });
  revalidatePath("/connections", "layout");
  revalidatePath("/admin/telegram");
  return { ok: true, message: "Bot removed. Staff assistants no longer reply on Telegram." };
}

export async function registerTelegramWebhookAction(): Promise<ActionState> {
  const admin = await requireAdmin();
  if (!(await getTelegramConfig())) return { ok: false, message: "Add the bot first." };

  const url = `${await appUrl()}${WEBHOOK_PATH}`;
  if (!url.startsWith("https://")) {
    return { ok: false, message: `Telegram requires HTTPS. ${url} won't work. Use your Vercel URL or set APP_URL.` };
  }
  try {
    await setWebhook(url);
  } catch (err) {
    return { ok: false, message: err instanceof TelegramError ? err.message : "Could not reach Telegram." };
  }
  await audit(admin, "telegram.webhook-registered", { type: "settings", id: "telegram" }, url);
  revalidatePath("/admin/telegram");
  return { ok: true, message: `Webhook registered: ${url}` };
}

