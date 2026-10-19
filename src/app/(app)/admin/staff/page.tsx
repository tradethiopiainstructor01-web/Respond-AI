import Link from "next/link";
import { requireAdmin } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { getDepartments } from "@/lib/departments";
import { createStaffAction } from "@/actions/staff";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PendingApprovals } from "@/components/pending-approvals";
import { Badge, PageHeader } from "@/components/ui";
import { User } from "@/models/User";
import { StaffFields } from "./staff-fields";
import { UserAIKey } from "@/models/UserAIKey";
import { AIKeyBadge } from "@/components/ai-key-badge";

export default async function StaffPage() {
  await requireAdmin();
  await connectDB();
  const [users, departments, keys] = await Promise.all([
    User.find({ approvalStatus: { $ne: "pending" } }).sort({ active: -1, department: 1, name: 1 }).lean(),
    getDepartments(),
    // Provider and status only; the key itself is never loaded here.
    UserAIKey.find({}, { userId: 1, provider: 1, status: 1, statusNote: 1 }).lean(),
  ]);
  const keyOf = new Map(keys.map((k) => [String(k.userId), k]));
  const activeCount = users.filter((u) => u.active && u.approvalStatus !== "rejected").length;

  return (
    <>
      <PageHeader title="Staff" description={`${activeCount} active accounts. People can also sign up themselves; you approve them here or on the dashboard.`} />

      <PendingApprovals />

      <div className="card mb-6 overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr><th>Name</th><th>Department</th><th>Job title</th><th>Status</th><th>AI key</th><th className="sr-only">Edit</th></tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const rejected = u.approvalStatus === "rejected";
              return (
                <tr key={String(u._id)} className={u.active && !rejected ? "" : "opacity-60"}>
                  <td>
                    <p className="font-medium">{u.name}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </td>
                  <td>{u.department || "—"}</td>
                  <td>{u.jobTitle || "—"}</td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {u.role === "admin" ? <Badge color="gold">Admin</Badge> : null}
                      {rejected ? (
                        <Badge color="red">Rejected</Badge>
                      ) : !u.active ? (
                        <Badge color="red">Deactivated</Badge>
                      ) : u.aiEnabled ? (
                        <Badge color="green">AI on</Badge>
                      ) : (
                        <Badge>AI paused</Badge>
                      )}
                    </div>
                  </td>
                  <td>
                    <AIKeyBadge aiKey={keyOf.get(String(u._id))} />
                  </td>
                  <td className="text-right">
                    <Link href={`/admin/staff/${String(u._id)}`} className="text-sm font-medium text-navy-700 hover:underline">Edit</Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="card">
        <h2 className="mb-1 font-semibold text-navy-900">Add a staff member yourself</h2>
        <p className="mb-4 text-sm text-slate-600">Accounts you create here are approved straight away.</p>
        <ActionForm action={createStaffAction} resetOnSuccess className="grid gap-4 sm:grid-cols-2">
          <StaffFields idPrefix="new" departments={departments.filter((d) => d.active).map((d) => d.name)} />
          <div>
            <label htmlFor="new-password" className="label">Initial password</label>
            <input id="new-password" name="password" type="text" required minLength={10} autoComplete="off" className="input" />
            <p className="hint">At least 10 characters. They can change it from their profile.</p>
          </div>
          <div className="sm:col-span-2">
            <SubmitButton pendingText="Creating…">Create account</SubmitButton>
          </div>
        </ActionForm>
      </section>
    </>
  );
}
