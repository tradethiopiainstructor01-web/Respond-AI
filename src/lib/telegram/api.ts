import "server-only";
import { connectDB } from "../db";
import { decrypt } from "../crypto";
import { CompanyChannel } from "@/models/CompanyChannel";
import { externalIdsOf } from "@/models/ChannelConnection";
import type { TgBusinessConnection, TgMessage, TgUser, TgWebhookInfo } from "./types";

export const WEBHOOK_PATH = "/api/telegram/webhook";
export const ALLOWED_UPDATES = ["message", "business_connection", "business_message"];

export type TelegramConfig = {
  token: string;
  secret: string;
  username: string;
  /** Where the settings come from: added by an admin in the dashboard, or env vars. */
  source: "dashboard" | "env";
};

// The bot settings are read on every webhook, so keep them briefly in memory.
// Other server instances pick up a change within this time.
const CACHE_MS = 60_000;
let cache: { value: TelegramConfig | null; at: number } | undefined;

export function clearTelegramConfigCache() {
  cache = undefined;
}

/** The company bot's settings, or null if no bot is set up yet. */
export async function getTelegramConfig(): Promise<TelegramConfig | null> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;

  let value: TelegramConfig | null = null;
  await connectDB();
  const doc = await CompanyChannel.findOne({ channel: "telegram" }).select("+encryptedToken +encryptedSecret").lean();
  if (doc?.encryptedToken && doc.encryptedSecret) {
    value = {
      token: decrypt(doc.encryptedToken),
      secret: decrypt(doc.encryptedSecret),
      username: externalIdsOf(doc).username ?? "",
      source: "dashboard",
    };
  } else if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_WEBHOOK_SECRET && process.env.TELEGRAM_BOT_USERNAME) {
    value = {
      token: process.env.TELEGRAM_BOT_TOKEN,
      secret: process.env.TELEGRAM_WEBHOOK_SECRET,
      username: process.env.TELEGRAM_BOT_USERNAME.replace(/^@/, ""),
      source: "env",
    };
  }
  cache = { value, at: Date.now() };
  return value;
}

export async function requireTelegramConfig(): Promise<TelegramConfig> {
  const config = await getTelegramConfig();
  if (!config) throw new Error("The Telegram bot is not set up yet");
  return config;
}

export class TelegramError extends Error {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(message);
  }
}

/** Calls the Bot API with an explicit token (used to verify a token before saving it). */
export async function callWithToken<T>(token: string, method: string, body: Record<string, unknown> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new TelegramError(`Could not reach Telegram (${method}). Check the internet connection.`);
  }
  const json = (await res.json().catch(() => null)) as
    | { ok: true; result: T }
    | { ok: false; description?: string; error_code?: number }
    | null;
  if (!json || !json.ok) {
    // Never include the token in errors.
    throw new TelegramError(`Telegram ${method} failed: ${json?.description ?? res.status}`, json?.error_code ?? res.status);
  }
  return json.result;
}

async function call<T>(method: string, body: Record<string, unknown> = {}): Promise<T> {
  const { token } = await requireTelegramConfig();
  return callWithToken<T>(token, method, body);
}

const MAX_TEXT = 4096;

export type SendArgs = { chatId: number; text: string; businessConnectionId?: string };

export function sendMessageWith(token: string, args: SendArgs) {
  return callWithToken<TgMessage>(token, "sendMessage", {
    chat_id: args.chatId,
    text: args.text.slice(0, MAX_TEXT),
    ...(args.businessConnectionId ? { business_connection_id: args.businessConnectionId } : {}),
    link_preview_options: { is_disabled: true },
  });
}

export const getBusinessConnectionWith = (token: string, id: string) =>
  callWithToken<TgBusinessConnection>(token, "getBusinessConnection", { business_connection_id: id });

export function setWebhookWith(token: string, url: string, secret: string) {
  return callWithToken<boolean>(token, "setWebhook", {
    url,
    secret_token: secret,
    allowed_updates: ALLOWED_UPDATES,
    max_connections: 20,
  });
}

export const deleteWebhook = (token: string) => callWithToken<boolean>(token, "deleteWebhook", {});

// --- The company bot -----------------------------------------------------------

export async function sendMessage(args: SendArgs) {
  return sendMessageWith((await requireTelegramConfig()).token, args);
}

export async function getBusinessConnection(id: string) {
  return getBusinessConnectionWith((await requireTelegramConfig()).token, id);
}

export const getMe = () => call<TgUser & { can_connect_to_business?: boolean }>("getMe");

export const getWebhookInfo = () => call<TgWebhookInfo>("getWebhookInfo");

export async function setWebhook(url: string) {
  const { token, secret } = await requireTelegramConfig();
  return setWebhookWith(token, url, secret);
}
