import { requireUser } from "@/lib/authz";
import { NewKnowledgeSource } from "@/components/knowledge/new-source";

export default async function NewMyKnowledgePage({ searchParams }: PageProps<"/knowledge/new">) {
  await requireUser();
  const { type } = await searchParams;
  return <NewKnowledgeSource scope="mine" basePath="/knowledge" type={typeof type === "string" ? type : undefined} />;
}
