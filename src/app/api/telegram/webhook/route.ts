import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { getTelegramConfig } from "@/lib/telegram/api";
import { processCompanyUpdate } from "@/lib/telegram/handler";
import type { TgUpdate } from "@/lib/telegram/types";

// The AI reply runs after the response, within this time budget.
export const maxDuration = 60;

function secretMatches(received: string, expected: string): boolean {
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const config = await getTelegramConfig();
  if (!config) return new Response("Telegram is not configured", { status: 503 });

  // Telegram sends the secret we registered with setWebhook in this header.
  const received = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!secretMatches(received, config.secret)) {
    return new Response("Unauthorized", { status: 401 });
  }

  let update: TgUpdate;
  try {
    update = (await request.json()) as TgUpdate;
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  // Reply 200 straight away so Telegram doesn't retry; do the work afterwards.
  after(async () => {
    try {
      await processCompanyUpdate(update);
    } catch (err) {
      console.error(`Telegram update ${update.update_id} failed`, err);
    }
  });

  return Response.json({ ok: true });
}
