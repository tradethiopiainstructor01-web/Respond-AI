import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { processUpdate } from "@/lib/telegram/handler";
import type { TgUpdate } from "@/lib/telegram/types";
import { ChannelConnection, externalIdsOf } from "@/models/ChannelConnection";

// Webhook for a staff member's own bot. Each bot has its own URL
// (/api/telegram/bot/<connection id>) and its own secret header.
export const maxDuration = 60;

function secretMatches(received: string, expected: string): boolean {
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) return new Response("Not found", { status: 404 });

  await connectDB();
  const conn = await ChannelConnection.findOne({ _id: id, channel: "telegram", "externalIds.kind": "own" })
    .select("+encryptedAccessToken +encryptedSecret")
    .lean();
  if (!conn?.encryptedAccessToken || !conn.encryptedSecret) return new Response("Not found", { status: 404 });

  const received = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!secretMatches(received, decrypt(conn.encryptedSecret))) return new Response("Unauthorized", { status: 401 });

  let update: TgUpdate;
  try {
    update = (await request.json()) as TgUpdate;
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  const token = decrypt(conn.encryptedAccessToken);
  const username = externalIdsOf(conn).botUsername ?? "";

  // Reply 200 straight away so Telegram doesn't retry; do the work afterwards.
  after(async () => {
    try {
      await processUpdate(update, { kind: "own", token, username, connectionId: conn._id, userId: conn.userId });
    } catch (err) {
      console.error(`Own-bot update ${update.update_id} failed`, err);
    }
  });

  return Response.json({ ok: true });
}
