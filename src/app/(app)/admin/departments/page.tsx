import { requireAdmin } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { getDepartments } from "@/lib/departments";
import { addDepartmentAction, renameDepartmentAction, setDepartmentActiveAction } from "@/actions/departments";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, PageHeader } from "@/components/ui";
import { User } from "@/models/User";

export default async function DepartmentsPage() {
  await requireAdmin();
  const departments = await getDepartments();
  await connectDB();
  const counts = await User.aggregate<{ _id: string; n: number }>([
    { $match: { approvalStatus: { $ne: "rejected" } } },
    { $group: { _id: "$department", n: { $sum: 1 } } },
  ]);
  const countOf = new Map(counts.map((c) => [c._id, c.n]));

  return (
    <>
      <PageHeader title="Departments" description="People choose one of these when they sign up. Only admins can change someone's department." />

      <section className="card mb-6">
        <h2 className="mb-3 font-semibold text-navy-900">Add a department</h2>
        <ActionForm action={addDepartmentAction} resetOnSuccess className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor="new-dept" className="sr-only">Department name</label>
          <input id="new-dept" name="name" required maxLength={60} className="input sm:max-w-xs" placeholder="e.g. Customer Service" />
          <SubmitButton pendingText="Adding…">Add</SubmitButton>
        </ActionForm>
      </section>

      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr><th>Name</th><th>People</th><th>Sign-up</th><th className="sr-only">Actions</th></tr>
          </thead>
          <tbody>
            {departments.map((d) => (
              <tr key={d.id} className={d.active ? "" : "opacity-60"}>
                <td>
                  <ActionForm action={renameDepartmentAction} className="flex gap-2">
                    <input type="hidden" name="id" value={d.id} />
                    <label htmlFor={`name-${d.id}`} className="sr-only">Name</label>
                    <input id={`name-${d.id}`} name="name" defaultValue={d.name} required maxLength={60} className="input py-1.5" />
                    <SubmitButton className="btn btn-ghost py-1.5" pendingText="…">Rename</SubmitButton>
                  </ActionForm>
                </td>
                <td className="whitespace-nowrap">{countOf.get(d.name) ?? 0}</td>
                <td>{d.active ? <Badge color="green">Shown</Badge> : <Badge>Hidden</Badge>}</td>
                <td className="text-right">
                  <ActionForm action={setDepartmentActiveAction}>
                    <input type="hidden" name="id" value={d.id} />
                    <input type="hidden" name="active" value={d.active ? "false" : "true"} />
                    <SubmitButton className="btn btn-ghost py-1.5 text-xs" pendingText="…">{d.active ? "Hide" : "Show"}</SubmitButton>
                  </ActionForm>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
