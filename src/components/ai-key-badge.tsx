import { Badge } from "./ui";

/** Admin view of someone's AI key: provider and whether it works. Never the key itself. */
export function AIKeyBadge({ aiKey }: { aiKey?: { provider: string; status: string; statusNote?: string } | null }) {
  if (!aiKey) return <Badge color="gold">No AI key</Badge>;
  const name = aiKey.provider === "gemini" ? "Gemini" : "OpenAI";
  return aiKey.status === "ok" ? (
    <Badge color="green">{name} ✓</Badge>
  ) : (
    <span title={aiKey.statusNote}>
      <Badge color="red">{name}: problem</Badge>
    </span>
  );
}
