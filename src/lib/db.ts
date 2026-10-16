import dns from "node:dns";
import mongoose from "mongoose";

// Some PCs/networks can't resolve mongodb+srv:// addresses ("querySrv
// ECONNREFUSED"), e.g. when Windows reports 127.0.0.1 as the DNS server.
// MONGODB_DNS_SERVERS="8.8.8.8,1.1.1.1" forces those DNS servers; without it
// we still fall back to public DNS automatically after such a failure.
const PUBLIC_DNS = ["8.8.8.8", "1.1.1.1"];

function configuredDnsServers(): string[] {
  return (process.env.MONGODB_DNS_SERVERS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function isSrvLookupError(err: unknown): boolean {
  const e = err as { message?: string; code?: string; syscall?: string };
  return e?.syscall === "querySrv" || /querySrv|queryTxt/.test(e?.message ?? "");
}

// Serverless functions are reused between requests, so we keep one
// connection promise on `globalThis` instead of reconnecting every time.
// (This also survives hot reloads in development.)
type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };

const globalForMongoose = globalThis as unknown as { _mongoose?: Cache };
const cache: Cache = (globalForMongoose._mongoose ??= { conn: null, promise: null });

function connect(uri: string) {
  return mongoose.connect(uri, {
    bufferCommands: false,
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10_000,
  });
}

async function connectWithDnsFallback(uri: string): Promise<typeof mongoose> {
  const servers = configuredDnsServers();
  if (servers.length) dns.setServers(servers);
  try {
    return await connect(uri);
  } catch (err) {
    if (!uri.startsWith("mongodb+srv://") || !isSrvLookupError(err)) throw err;
    console.warn("MongoDB address lookup failed with this computer's DNS; retrying with public DNS (8.8.8.8, 1.1.1.1).");
    dns.setServers(PUBLIC_DNS);
    return connect(uri);
  }
}

export async function connectDB(uri = process.env.MONGODB_URI): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;
  if (!uri) throw new Error("MONGODB_URI is not set");

  cache.promise ??= connectWithDnsFallback(uri);

  try {
    cache.conn = await cache.promise;
  } catch (err) {
    cache.promise = null;
    throw err;
  }
  return cache.conn;
}
