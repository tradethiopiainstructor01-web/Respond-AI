"use server";

import { revalidatePath } from "next/cache";
import { connectDB } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { audit } from "@/lib/audit";
import type { ActionState } from "@/lib/validation";
import { Settings } from "@/models/Settings";

export async function setGlobalAiAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const aiEnabled = formData.get("enabled") === "true";

  await connectDB();
  await Settings.updateOne({ key: "global" }, { aiEnabled }, { upsert: true });
  await audit(admin, aiEnabled ? "settings.ai-on" : "settings.ai-off", { type: "settings", id: "global" });
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: aiEnabled ? "AI replies are on for everyone." : "AI replies are paused for everyone.",
  };
}

/** Telegram welcome on/off (one click). When on, company accounts send it once per new contact and the AI stops replying on Telegram. */
export async function setTelegramWelcomeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const enabled = formData.get("enabled") === "true";

  await connectDB();
  await Settings.updateOne({ key: "global" }, { telegramWelcomeEnabled: enabled }, { upsert: true });
  await audit(admin, enabled ? "settings.telegram-welcome-on" : "settings.telegram-welcome-off", { type: "settings", id: "global" });
  revalidatePath("/admin/settings");
  return {
    ok: true,
    message: enabled
      ? "Telegram welcome is on. New Telegram contacts of staff accounts get it once; the AI no longer replies on Telegram."
      : "Telegram welcome is off. The AI replies on Telegram as usual.",
  };
}

/** Saves the Telegram welcome text (doesn't change on/off). */
export async function saveTelegramWelcomeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const text = String(formData.get("text") ?? "").replace(/\r\n/g, "\n").trim();
  if (!text) return { ok: false, message: "Write the welcome message first." };
  if (text.length > 4000) return { ok: false, message: "The message is too long for Telegram (max 4,000 characters)." };

  await connectDB();
  await Settings.updateOne({ key: "global" }, { telegramWelcomeText: text }, { upsert: true });
  await audit(admin, "settings.telegram-welcome-text", { type: "settings", id: "global" }, `${text.length} characters`);
  revalidatePath("/admin/settings");
  return { ok: true, message: "Welcome text saved. New contacts get this version." };
}
