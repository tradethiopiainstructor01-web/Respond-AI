import "server-only";
import { connectDB } from "./db";
import { Settings } from "@/models/Settings";

export async function getGlobalSettings(): Promise<{ aiEnabled: boolean }> {
  await connectDB();
  const doc = await Settings.findOneAndUpdate(
    { key: "global" },
    { $setOnInsert: { key: "global", aiEnabled: true } },
    { upsert: true, returnDocument: "after", lean: true },
  );
  return { aiEnabled: doc?.aiEnabled ?? true };
}
