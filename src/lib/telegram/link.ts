import "server-only";
import { createHash, randomBytes } from "node:crypto";

// One-time codes for linking a Telegram account to a staff account via
// https://t.me/<bot>?start=<code>. Only the SHA-256 hash is stored.

export const LINK_CODE_TTL_MINUTES = 30;

export function newLinkCode(): { code: string; hash: string; expiresAt: Date } {
  const code = randomBytes(18).toString("base64url"); // 24 chars, allowed in /start payloads
  return { code, hash: hashLinkCode(code), expiresAt: new Date(Date.now() + LINK_CODE_TTL_MINUTES * 60_000) };
}

export function hashLinkCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}
