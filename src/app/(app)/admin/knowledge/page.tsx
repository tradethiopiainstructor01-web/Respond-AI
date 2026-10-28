import { requireAdmin } from "@/lib/authz";
import { KnowledgeList } from "@/components/knowledge/knowledge-list";

export default async function CompanyKnowledgePage({ searchParams }: PageProps<"/admin/knowledge">) {
  await requireAdmin();
  return (
    <KnowledgeList
      scope="company"
      basePath="/admin/knowledge"
      title="AI Knowledge Sources (company)"
      description="Company knowledge used by every staff assistant (not by personal-use accounts). Changes apply to the next message."
      emptyText="Add company knowledge so staff assistants can give accurate, company-specific answers. Without it, they can only greet people and say they'll check."
      searchParams={await searchParams}
    />
  );
}
