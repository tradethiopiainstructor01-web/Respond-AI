import { connectDB } from "./db";

// Keeps the database connection warm while the server runs, so the first
// message after a quiet night isn't slow. Started once from instrumentation.ts.

const EVERY_MS = 4 * 60 * 1000;
const state = globalThis as unknown as { _keepWarm?: NodeJS.Timeout };

async function ping() {
  try {
    const conn = await connectDB();
    await conn.connection.db?.admin().command({ ping: 1 });
  } catch (err) {
    // Not fatal: the next request (or ping) reconnects.
    console.warn("keep-warm: database ping failed", err instanceof Error ? err.message : err);
  }
}

export function startKeepWarm() {
  if (state._keepWarm) return;
  void ping(); // warm up right after start, without delaying the server
  state._keepWarm = setInterval(ping, EVERY_MS);
  state._keepWarm.unref?.(); // never keeps the process alive on its own
}
