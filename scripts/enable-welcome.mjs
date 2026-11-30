/**
 * Enable the Telegram welcome mode and update the text in the database.
 * Usage: node scripts/enable-welcome.mjs
 */
import dns from "node:dns";
import { readFileSync } from "node:fs";
import mongoose from "mongoose";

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

const DNS_SERVERS = (env.MONGODB_DNS_SERVERS ?? "").split(",").map(s => s.trim()).filter(Boolean);
if (DNS_SERVERS.length) dns.setServers(DNS_SERVERS);

const WELCOME_TEXT = `🌍 WELCOME TO TRADEETHIOPIA GROUP!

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

await mongoose.connect(env.MONGODB_URI, { bufferCommands: false, serverSelectionTimeoutMS: 10_000 });
console.log("Connected to MongoDB ✅");

const result = await mongoose.connection.db.collection("settings").updateOne(
  { key: "global" },
  {
    $set: {
      telegramWelcomeEnabled: true,
      telegramWelcomeText: WELCOME_TEXT,
    },
    $setOnInsert: { key: "global", aiEnabled: true },
  },
  { upsert: true },
);

console.log(`\n✅ Telegram welcome mode ENABLED`);
console.log(`   Modified: ${result.modifiedCount}, Upserted: ${result.upsertedCount}`);
console.log(`\nEvery incoming Telegram message will now get this fixed reply.`);

await mongoose.disconnect();
