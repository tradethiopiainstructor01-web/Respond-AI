import { connectDB } from "@/lib/db";

// Keep-warm / uptime check. An external scheduler (e.g. cron-job.org) calls this
// every few minutes so the app and its database connection never go cold.
// It reveals nothing beyond "up" or "down".
export async function GET() {
  const started = Date.now();
  try {
    const conn = await connectDB();
    await conn.connection.db?.admin().command({ ping: 1 });
    return Response.json({ ok: true, db: "up", ms: Date.now() - started }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false, db: "down" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
