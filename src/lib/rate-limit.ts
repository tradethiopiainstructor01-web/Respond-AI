import "server-only";
import { connectDB } from "./db";
import { RateLimit } from "@/models/RateLimit";

/**
 * Fixed-window rate limiter stored in MongoDB (works across serverless
 * instances). Returns true if the request is allowed.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  await connectDB();
  const window = Math.floor(Date.now() / 1000 / windowSeconds);
  const docKey = `${key}:${window}`;
  const expiresAt = new Date((window + 1) * windowSeconds * 1000);

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const doc = await RateLimit.findOneAndUpdate(
        { key: docKey },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
        { upsert: true, returnDocument: "after", lean: true },
      );
      return (doc?.count ?? 1) <= limit;
    } catch (err) {
      // Two simultaneous upserts can race on the unique index; retry once.
      if ((err as { code?: number }).code !== 11000 || attempt === 1) throw err;
    }
  }
  return true;
}

export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
}
