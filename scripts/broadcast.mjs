/**
 * Broadcast a message to ALL Telegram contacts via business_connection_id.
 * Optimized: pre-loads all data in bulk, then sends.
 *
 * Usage:  node scripts/broadcast.mjs
 */

import { createDecipheriv } from "node:crypto";
import dns from "node:dns";
import { readFileSync } from "node:fs";
import mongoose from "mongoose";

// ── Load .env.local ───────────────────────────────────────────────────────
const envUrl = new URL("../.env.local", import.meta.url);
const envFilePath = process.platform === "win32"
  ? decodeURIComponent(envUrl.pathname).replace(/^\/([A-Z]:)/, "$1")
  : decodeURIComponent(envUrl.pathname);
const envText = readFileSync(envFilePath, "utf8");
const env = {};
for (const line of envText.split("\n")) {
  const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?(.*?)"?\s*$/);
  if (m) env[m[1]] = m[2];
}

const MONGODB_URI = env.MONGODB_URI;
const ENCRYPTION_KEY = env.ENCRYPTION_KEY;
const DNS_SERVERS = (env.MONGODB_DNS_SERVERS ?? "").split(",").map(s => s.trim()).filter(Boolean);

if (!MONGODB_URI) { console.error("MONGODB_URI not set"); process.exit(1); }
if (!ENCRYPTION_KEY) { console.error("ENCRYPTION_KEY not set"); process.exit(1); }

// ── Decrypt helper ────────────────────────────────────────────────────────
function decryptionKey() {
  const raw = ENCRYPTION_KEY.trim();
  const buf = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  if (buf.length !== 32) throw new Error("ENCRYPTION_KEY must be 32 bytes");
  return buf;
}
function decrypt(payload) {
  const [version, iv, tag, ciphertext] = payload.split(":");
  if (version !== "v1") throw new Error("Unrecognised encrypted payload");
  const decipher = createDecipheriv("aes-256-gcm", decryptionKey(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64")), decipher.final()]).toString("utf8");
}

// ── The message ───────────────────────────────────────────────────────────
const MESSAGE = `🌍 WELCOME TO TRADEETHIOPIA GROUP!

Connecting Marketplace, Empowering Business

Thank you for connecting with us! 🤝

We help businesses, entrepreneurs, exporters, importers, and professionals access local and international business opportunities.

🚀 EXPLORE OUR SERVICES

🛒 B2B & E-Commerce Marketplace
Find international buyers, suppliers, products, and business opportunities.
🌐 https://tradethiopia.com

🎓 TESBINN – Business & Innovation Training
Develop your skills in Import-Export, Coffee Cupping, AI for Business, Digital Marketing, Logistics, and more.
🌐 https://tesbinn.com

🌎 Ethio-International Expo
Participate in local and international exhibitions, trade missions, and B2B networking events.
🌐 https://ethiointernationalexpo.com

📺 TradEx TV & Radio
Discover business news, interviews, market insights, and international trade opportunities.
🌐 https://tradextv.com

📲 CONNECT WITH US

🔹 LinkedIn: https://linkedin.com/company/tradeethiopia/

🔹 X (Twitter): https://x.com/trade_ethiopia

🔹 Facebook: https://facebook.com/tradeethiopian

🔹 YouTube: https://youtu.be/QU0KZx7mOdQ

🏆 Celebrating Our 10th Anniversary – April 2027!

💬 How can we assist you today?

Please tell us whether you are interested in:

1. Importing or Exporting
2. Business Training
3. International Buyers & Suppliers
4. Exhibitions & Trade Missions
5. Business Consultancy
6. E-Commerce Subscription
7. Coffee & Machinery

Our team will be happy to assist you.

TradeEthiopia Group
🌍 Connecting Marketplace, Empowering Business`;

// ── Telegram API ──────────────────────────────────────────────────────────
async function sendTelegram(token, chatId, text, businessConnectionId) {
  const body = {
    chat_id: chatId,
    text: text.slice(0, 4096),
    link_preview_options: { is_disabled: true },
  };
  if (businessConnectionId) body.business_connection_id = businessConnectionId;
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  return res.json();
}

// ── Main ──────────────────────────────────────────────────────────────────
async function main() {
  if (DNS_SERVERS.length) dns.setServers(DNS_SERVERS);

  console.log("Connecting to MongoDB…");
  await mongoose.connect(MONGODB_URI, { bufferCommands: false, serverSelectionTimeoutMS: 10_000 });
  console.log("Connected ✅\n");
  const db = mongoose.connection.db;

  // ── 1. Load all tokens in bulk ──────────────────────────────────────────

  // Company bot token
  const companyDoc = await db.collection("companyChannels").findOne(
    { channel: "telegram" },
    { projection: { encryptedToken: 1, externalIds: 1 } },
  );
  let companyToken = null;
  if (companyDoc?.encryptedToken) {
    companyToken = decrypt(companyDoc.encryptedToken);
    console.log(`Company bot: @${companyDoc.externalIds?.username ?? "?"}`);
  }

  // ALL telegram connections (including own bots) — load in one query
  const allConns = await db.collection("channelConnections").find(
    { channel: "telegram" },
    { projection: { externalIds: 1, userId: 1, status: 1, encryptedAccessToken: 1 } },
  ).toArray();
  console.log(`Loaded ${allConns.length} channel connections.`);

  // Build businessConnectionId → token map
  const bcIdToToken = new Map();
  const ownBotTokensByBotId = new Map();

  for (const conn of allConns) {
    const ext = conn.externalIds ?? {};
    const bcId = ext.businessConnectionId;

    if (ext.kind === "own" && conn.encryptedAccessToken) {
      try {
        const token = decrypt(conn.encryptedAccessToken);
        if (ext.botId) ownBotTokensByBotId.set(ext.botId, token);
        if (bcId) bcIdToToken.set(bcId, token);
      } catch {}
    } else if (bcId && companyToken) {
      bcIdToToken.set(bcId, companyToken);
    }
  }
  console.log(`Business connections mapped: ${bcIdToToken.size}`);
  console.log(`Own bot tokens: ${ownBotTokensByBotId.size}\n`);

  // ── 2. Get unique contacts using aggregation ────────────────────────────
  console.log("Querying unique contacts…");

  // Use aggregation to get the latest message per unique (from) with its externalMessageId
  const contacts = await db.collection("messages").aggregate([
    { $match: { channel: "telegram", direction: "in" } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: "$from", externalMessageId: { $first: "$externalMessageId" }, userId: { $first: "$userId" } } },
    { $match: { _id: { $regex: /^\d+$/ } } },
  ]).toArray();

  console.log(`Found ${contacts.length} unique contacts.\n`);

  if (contacts.length === 0) {
    console.log("No contacts found. Nothing to send.");
    await mongoose.disconnect();
    return;
  }

  // ── 3. Resolve token + bcId for each contact ───────────────────────────
  const toSend = [];

  for (const c of contacts) {
    const chatId = c._id;
    const parts = (c.externalMessageId ?? "").split(":");
    if (parts.length < 3) continue;

    const prefix = parts[0];
    if (prefix.startsWith("bot")) {
      // Direct bot chat
      const botId = prefix.replace("bot", "");
      const token = ownBotTokensByBotId.get(botId);
      toSend.push({ chatId, token: token ?? null, bcId: null, source: "direct" });
    } else {
      // Business message — prefix is the bcId
      const token = bcIdToToken.get(prefix);
      toSend.push({ chatId, token: token ?? companyToken, bcId: prefix, source: "business" });
    }
  }

  console.log(`Ready to send to ${toSend.length} contacts.\n`);

  // ── 4. Broadcast ────────────────────────────────────────────────────────
  let sent = 0, failed = 0, skipped = 0;

  for (let i = 0; i < toSend.length; i++) {
    const { chatId, token, bcId, source } = toSend[i];

    if (!token) {
      skipped++;
      continue;
    }

    try {
      const result = await sendTelegram(token, Number(chatId), MESSAGE, bcId);
      if (result.ok) {
        sent++;
        if (sent % 20 === 0 || sent === 1) console.log(`  ✅ ${sent} sent so far… (${i + 1}/${toSend.length})`);
      } else {
        failed++;
        console.log(`  ❌ ${chatId}: ${result.description} (${source})`);
      }
    } catch (err) {
      failed++;
      console.log(`  ❌ ${chatId}: ${err.message}`);
    }
    // Telegram rate limit: max 30 msg/sec
    await new Promise(r => setTimeout(r, 40));
  }

  console.log(`\n🎯 Broadcast complete!`);
  console.log(`   ✅ Sent: ${sent}`);
  console.log(`   ❌ Failed: ${failed}`);
  console.log(`   ⏭️  Skipped (no token): ${skipped}`);
  console.log(`   📊 Total contacts: ${toSend.length}`);
  await mongoose.disconnect();
}

main().catch(err => {
  console.error("Fatal error:", err);
  process.exit(1);
});
