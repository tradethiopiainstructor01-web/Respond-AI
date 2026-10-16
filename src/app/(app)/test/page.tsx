import { requireUser } from "@/lib/authz";
import { PageHeader } from "@/components/ui";
import { TestForm } from "./test-form";

export default async function TestPage() {
  await requireUser();
  return (
    <>
      <PageHeader
        title="Test my assistant"
        description="Paste a message as if someone sent it to you. You'll see exactly what your assistant would do. Nothing is sent or saved."
      />
      <TestForm />
    </>
  );
}
