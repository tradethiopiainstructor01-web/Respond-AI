import "server-only";
import { connectDB } from "./db";
import { Settings } from "@/models/Settings";

export const DEFAULT_TELEGRAM_WELCOME = `Welcome to TradeEthiopia!

To find international buyers/suppliers : tradethiopia.com

To attend our trainings : tesbinn.com

To attend our local & international expos : ethiointernationalexpo.com
For our business Tv & radio programs : tradeethiopiabusinesstv.com

For TradeEthiopia agent assistant :
https://t.me/TradeEthiopiaGroupSalesBot
Linkedin : linkedin.com/company/tradeethiopia/
Twitter : x.com/trade_ethiopia?t=3-KMZLyDiH52mkoOExg1ag&s=09
Facebook : facebook.com/tradeethiopian?mibextid=vk8aRt

YouTube: https://youtu.be/QU0KZx7mOdQ?si=f1_shSGT7QkK9P7l`;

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
