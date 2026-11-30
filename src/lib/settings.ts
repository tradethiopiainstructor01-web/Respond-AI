import "server-only";
import { connectDB } from "./db";
import { Settings } from "@/models/Settings";

export const DEFAULT_TELEGRAM_WELCOME = `🌍 WELCOME TO TRADEETHIOPIA GROUP!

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

export type GlobalSettings = {
  aiEnabled: boolean;
  telegramWelcome: { enabled: boolean; text: string };
};

export async function getGlobalSettings(): Promise<GlobalSettings> {
  await connectDB();
  const doc = await Settings.findOneAndUpdate(
    { key: "global" },
    { $setOnInsert: { key: "global", aiEnabled: true } },
    { upsert: true, returnDocument: "after", lean: true },
  );
  const text = doc?.telegramWelcomeText?.trim() || DEFAULT_TELEGRAM_WELCOME;
  return {
    aiEnabled: doc?.aiEnabled ?? true,
    telegramWelcome: { enabled: Boolean(doc?.telegramWelcomeEnabled), text },
  };
}
