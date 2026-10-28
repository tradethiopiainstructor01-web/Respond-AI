import "server-only";
import { connectDB } from "../db";
import { Knowledge } from "@/models/Knowledge";
import { User } from "@/models/User";
import { isPersonalUser } from "./mode";

/**
 * Greeting sent when a customer opens a staff member's bot (/start).
 * Built without an AI call: who the assistant is, which officer it works for,
 * and what the customer can ask about (taken from the knowledge base).
 */
export async function buildWelcome(userId: unknown): Promise<string> {
  await connectDB();
  const officer = await User.findById(userId, { name: 1, jobTitle: 1, department: 1 }).lean();
  const personal = officer ? isPersonalUser(officer) : false;
  const owner = officer?._id;
  // Same knowledge the assistant uses: personal → only their own; company → company + their own.
  const entries = await Knowledge.find(personal ? { ownerId: owner } : { $or: [{ ownerId: null }, { ownerId: owner }] }, { title: 1, category: 1 })
    .sort({ updatedAt: -1 })
    .limit(50)
    .lean();

  const categories = [...new Set(entries.map((e) => readable(e.category)).filter((c) => c && c !== "General"))];
  const titles = [...new Set(entries.map((e) => readable(e.title)).filter(Boolean))];
  const topics = (categories.length >= 2 ? categories : titles).slice(0, 3);
  const askAbout = topics.length ? ` You can ask me about ${listOf(topics)}.` : "";
  const amharic = `\n\nሰላም! እንዴት ልረዳዎት እችላለሁ?`;

  // Written as the person, in the first person.
  if (personal) {
    return `Hi! 👋 This is ${officer?.name ?? "me"}. I'm answering with the help of my AI assistant.${askAbout} How can I help you?${amharic}`;
  }
  const who = officer ? `${officer.name}${officer.jobTitle ? `, ${officer.jobTitle}` : ""} at TradeEthiopia` : "TradeEthiopia";
  return `Hello! 👋 This is ${who}. I'm answering with the help of TradeEthiopia's AI assistant to support you on your journey with us.${askAbout} How can I help you today?${amharic}`;
}

/** Turns titles like "04_TESBINN_Training.pdf" into "TESBINN Training"; drops ones that aren't real topics. */
function readable(raw: string | undefined): string {
  const t = (raw ?? "")
    .replace(/\.(pdf|docx?|txt|md|csv)$/i, "")
    .replace(/^[\d\s._-]+/, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (t.length < 4 || /^(know|knowledge|knowlage|test|untitled|new|doc|document|about (me|us)|my )/i.test(t) || /\bnotes?$/i.test(t)) return "";
  return t;
}

function listOf(items: string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
