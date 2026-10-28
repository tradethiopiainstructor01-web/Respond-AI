import { requireUser } from "@/lib/authz";
import { isPersonalUser } from "@/lib/ai/mode";
import { KnowledgeList } from "@/components/knowledge/knowledge-list";

export default async function MyKnowledgePage({ searchParams }: PageProps<"/knowledge">) {
  const user = await requireUser();
  const personal = isPersonalUser(user);
  return (
    <KnowledgeList
      scope="mine"
      ownerId={user.id}
      basePath="/knowledge"
      title="My knowledge"
      description={
        personal
          ? "Information only your assistant uses (personal use). Add what you want it to know about you, your work and what you offer."
          : "Your own information. Your assistant uses it together with the company knowledge. Only your assistant sees it."
      }
      emptyText={
        personal
          ? "Add notes or documents about yourself and what you offer. Without them, your assistant can only greet people and say you'll get back to them."
          : "Add notes or documents about your own work: your responsibilities, products you handle, common questions you get."
      }
      searchParams={await searchParams}
    />
  );
}
