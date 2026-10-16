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
