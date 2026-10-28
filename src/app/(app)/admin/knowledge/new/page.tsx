import { requireAdmin } from "@/lib/authz";
import { NewKnowledgeSource } from "@/components/knowledge/new-source";

export default async function NewCompanyKnowledgePage({ searchParams }: PageProps<"/admin/knowledge/new">) {
  await requireAdmin();
  const { type } = await searchParams;
  return <NewKnowledgeSource scope="company" basePath="/admin/knowledge" type={typeof type === "string" ? type : undefined} />;
}
