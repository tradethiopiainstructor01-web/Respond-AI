import { connectDB } from "@/lib/db";
import { getDepartments } from "@/lib/departments";
import { reviewSignupAction } from "@/actions/approvals";
import { User } from "@/models/User";
import { ActionForm, SubmitButton } from "./action-form";
import { formatDateTime } from "./ui";

/** Admin dashboard panel: new sign-ups waiting for approval. Renders nothing when there are none. */
export async function PendingApprovals() {
  await connectDB();
  const [pending, departments] = await Promise.all([
    User.find({ approvalStatus: "pending" }).sort({ createdAt: 1 }).lean(),
    getDepartments(),
  ]);
  if (pending.length === 0) return null;

  return (
    <section className="card mb-6 border-gold-400 ring-1 ring-gold-400/40">
      <h2 className="mb-1 font-semibold text-navy-900">
        Pending approvals <span className="ml-1 rounded-full bg-gold-500 px-2 py-0.5 text-xs font-bold text-navy-950">{pending.length}</span>
      </h2>
      <p className="mb-4 text-sm text-slate-600">These people signed up and can&apos;t use the app until you approve them.</p>
      <ul className="divide-y divide-navy-50">
        {pending.map((u) => {
          const id = String(u._id);
          return (
            <li key={id} className="flex flex-col gap-3 py-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <p className="font-medium text-navy-900">{u.name}</p>
                <p className="truncate text-sm text-slate-600">{u.email}</p>
                <p className="text-xs text-slate-500">
                  {u.jobTitle ? `${u.jobTitle} · ` : ""}Signed up {formatDateTime(u.createdAt)}
                </p>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <ActionForm action={reviewSignupAction} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="decision" value="approve" />
                  <div>
                    <label htmlFor={`dept-${id}`} className="label text-xs">Department</label>
                    <select id={`dept-${id}`} name="department" defaultValue={u.department} className="input py-1.5">
                      <option value="">None (personal use)</option>
                      {u.department && !departments.some((d) => d.name === u.department) ? <option value={u.department}>{u.department}</option> : null}
                      {departments.map((d) => (
                        <option key={d.id} value={d.name}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <SubmitButton className="btn btn-primary py-1.5" pendingText="Approving…">Approve</SubmitButton>
                </ActionForm>
                <ActionForm action={reviewSignupAction} confirm={`Reject ${u.name}? The email stays blocked from signing up again.`}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="decision" value="reject" />
                  <SubmitButton className="btn btn-danger py-1.5" pendingText="Rejecting…">Reject</SubmitButton>
                </ActionForm>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
