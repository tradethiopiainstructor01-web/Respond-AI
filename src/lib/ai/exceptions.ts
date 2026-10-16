import "server-only";
import { Types } from "mongoose";
import { connectDB } from "../db";
import { Exception } from "@/models/Exception";
import type { Channel } from "../constants";

/**
 * Normalise a sender identifier so the same person matches however it was
 * typed: "@Abebe" → "abebe", "Name@Mail.com" → "name@mail.com",
 * "+251 91 123 4567" / "0911234567" → "251911234567".
 */
export function normalizeIdentifier(raw: string): string {
  let v = raw.trim().toLowerCase();
  if (v.startsWith("mailto:")) v = v.slice(7);
  if (v.startsWith("@")) v = v.slice(1);

  if (/^\+?[\d\s\-().]{6,}$/.test(v)) {
    v = v.replace(/\D/g, "");
    // Ethiopian local mobile format (09xxxxxxxx / 07xxxxxxxx) → international.
    if (/^0[79]\d{8}$/.test(v)) v = `251${v.slice(1)}`;
  }
  return v;
}

/**
 * Returns the matching exception (if any) for this sender. A sender can have
 * several identifiers – e.g. a Telegram user id and a username – and any
 * match counts.
 */
export async function findException(
  userId: string,
  channel: Channel,
  senderIds: string[],
): Promise<{ label: string; identifier: string } | null> {
  const ids = [...new Set(senderIds.filter(Boolean).map(normalizeIdentifier))].filter(Boolean);
  if (ids.length === 0) return null;

  await connectDB();
  const match = await Exception.findOne({
    userId: new Types.ObjectId(userId),
    channel: { $in: [channel, "all"] },
    identifier: { $in: ids },
  }).lean();

  return match ? { label: match.label, identifier: match.identifier } : null;
}
