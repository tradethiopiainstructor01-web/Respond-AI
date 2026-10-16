"use server";

import { revalidatePath } from "next/cache";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { aiProvider, hasAIKey } from "@/lib/env";
import { previewIncoming, type Preview } from "@/lib/ai/pipeline";
import { objectId, parseForm, TestAssistantSchema, type ActionState } from "@/lib/validation";
import { User } from "@/models/User";
import { Message } from "@/models/Message";

export async function setMyAiAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const aiEnabled = formData.get("enabled") === "true";

  await connectDB();
  await User.updateOne({ _id: user.id }, { aiEnabled });
  await audit(user, aiEnabled ? "assistant.resume" : "assistant.pause", { type: "user", id: user.id });
  revalidatePath("/", "layout");
  return { ok: true, message: aiEnabled ? "Your assistant is on." : "Your assistant is paused." };
}

export async function markFollowUpDoneAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = objectId.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "Invalid message." };

  await connectDB();
  const res = await Message.updateOne(
    { _id: id.data, userId: new Types.ObjectId(user.id) },
    { followUpDone: formData.get("done") !== "false" },
  );
  if (res.matchedCount === 0) return { ok: false, message: "Message not found." };
  revalidatePath("/messages");
  revalidatePath("/dashboard");
  return { ok: true, message: "Updated." };
}

export type TestState =
  | { ok: false; message: string }
  | { ok: true; message: string; input: { senderId: string; text: string }; preview: Preview }
  | null;

export async function testAssistantAction(_prev: TestState, formData: FormData): Promise<TestState> {
  const user = await requireUser();
  const { ok, data, error } = parseForm(TestAssistantSchema, formData);
  if (!ok) return { ok: false, message: error };
  const provider = aiProvider();
  if (!hasAIKey(provider)) {
    return {
      ok: false,
      message:
        provider === "gemini"
          ? "The AI isn't connected yet: GEMINI_API_KEY is missing. Get a key at aistudio.google.com, add it to .env.local / Railway and restart the app."
          : "The AI isn't connected yet: OPENAI_API_KEY is missing. Add your OpenAI API key (platform.openai.com → API keys) to .env.local / Railway and restart the app.",
    };
  }

  const preview = await previewIncoming({
    userId: user.id,
    channel: data.channel,
    senderIds: [data.senderId],
    senderName: data.senderName,
    text: data.text,
  });
  return { ok: true, message: "", input: { senderId: data.senderId, text: data.text }, preview };
}
