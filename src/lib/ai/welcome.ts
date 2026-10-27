import "server-only";
import { connectDB } from "../db";
import { Knowledge } from "@/models/Knowledge";
import { User } from "@/models/User";

/**
 * Greeting sent when a customer opens a staff member's bot (/start).
 * Built without an AI call: who the assistant is, which officer it works for,
 * and what the customer can ask about (taken from the knowledge base).
 */
export async function buildWelcome(userId: unknown): Promise<string> {
  await connectDB();
  const [officer, entries] = await Promise.all([
    User.findById(userId, { name: 1, jobTitle: 1 }).lean(),
    Knowledge.find({}, { title: 1, category: 1 }).sort({ updatedAt: -1 }).limit(50).lean(),
  ]);

  const who = officer ? `${officer.name}${officer.jobTitle ? `, ${officer.jobTitle}` : ""}` : "our team";
  const categories = [...new Set(entries.map((e) => e.category).filter((c) => c && c !== "General"))];
  const topics = (categories.length >= 2 ? categories : entries.map((e) => e.title)).slice(0, 4);
  const askAbout = topics.length ? ` You can ask me about ${listOf(topics)}.` : "";

  return (
    `Hello! 👋 I'm TradeEthiopia's AI assistant for ${who}. I'm here to help you on your journey with TradeEthiopia.${askAbout} How can I help you today?` +
    `\n\nሰላም! የTradeEthiopia AI ረዳት ነኝ። እንዴት ልረዳዎት እችላለሁ?`
  );
}

function listOf(items: string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
