import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { objectId } from "@/lib/validation";
import { resetPasswordAction, setStaffActiveAction, updateStaffAction } from "@/actions/staff";
import { reviewSignupAction } from "@/actions/approvals";
import { getDepartments } from "@/lib/departments";
import { AIKeyBadge } from "@/components/ai-key-badge";
import { UserAIKey } from "@/models/UserAIKey";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, PageHeader, formatDateTime } from "@/components/ui";
import { User } from "@/models/User";
import { StaffFields } from "../staff-fields";

export default async function EditStaffPage({ params }: PageProps<"/admin/staff/[id]">) {
  const admin = await requireAdmin();
  const { id } = await params;
  if (!objectId.safeParse(id).success) notFound();

  await connectDB();
  const [user, departments, aiKey] = await Promise.all([
    User.findById(id).lean(),
    getDepartments(),
    UserAIKey.findOne({ userId: id }, { provider: 1, status: 1, statusNote: 1 }).lean(),
  ]);
  if (!user) notFound();
  const isSelf = admin.id === id;
  const status = user.approvalStatus ?? "approved";

  return (
    <>
      <Link href="/admin/staff" className="mb-4 inline-block text-sm text-navy-700 hover:underline">← All staff</Link>
      <PageHeader title={user.name} description={`Account created ${formatDateTime(user.createdAt)}`}>
        {status === "pending" ? (
          <Badge color="gold">Waiting for approval</Badge>
        ) : status === "rejected" ? (
          <Badge color="red">Rejected</Badge>
        ) : user.active ? (
          <Badge color="green">Active</Badge>
        ) : (
          <Badge color="red">Deactivated</Badge>
        )}
        <AIKeyBadge aiKey={aiKey} />
      </PageHeader>
      {aiKey?.status === "error" && aiKey.statusNote ? (
        <p className="-mt-3 mb-6 text-xs text-red-700">AI key problem: {aiKey.statusNote}</p>
      ) : null}

      {status !== "approved" && !isSelf ? (
        <section className="card mb-6 border-gold-400">
          <h2 className="mb-1 font-semibold text-navy-900">{status === "pending" ? "Approve this sign-up?" : "This sign-up was rejected"}</h2>
          <p className="mb-4 text-sm text-slate-600">
            {status === "pending"
              ? "They can't use the app until you approve them."
              : "The email stays blocked from signing up again. You can still approve them if it was a mistake."}
          </p>
          <div className="flex flex-wrap gap-2">
            <ActionForm action={reviewSignupAction}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="decision" value="approve" />
              <input type="hidden" name="department" value={user.department} />
              <SubmitButton pendingText="Approving…">{status === "pending" ? "Approve" : "Approve anyway"}</SubmitButton>
            </ActionForm>
            {status === "pending" ? (
              <ActionForm action={reviewSignupAction} confirm={`Reject ${user.name}?`}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="decision" value="reject" />
                <SubmitButton className="btn btn-danger" pendingText="Rejecting…">Reject</SubmitButton>
              </ActionForm>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="card mb-6">
        <h2 className="mb-4 font-semibold text-navy-900">Details</h2>
        <ActionForm action={updateStaffAction} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="id" value={id} />
          <StaffFields idPrefix="edit" values={user} departments={departments.map((d) => d.name)} />
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="aiEnabled" defaultChecked={user.aiEnabled} className="size-4 accent-navy-900" />
            AI assistant enabled for this person
          </label>
          <div className="sm:col-span-2">
            <SubmitButton>Save changes</SubmitButton>
          </div>
        </ActionForm>
      </section>

      <section className="card mb-6">
        <h2 className="mb-1 font-semibold text-navy-900">Reset password</h2>
        <p className="mb-4 text-sm text-slate-600">Set a new password and share it with them securely.</p>
        <ActionForm action={resetPasswordAction} resetOnSuccess className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="id" value={id} />
          <div className="flex-1">
            <label htmlFor="reset-password" className="label">New password</label>
            <input id="reset-password" name="password" type="text" required minLength={10} autoComplete="off" className="input" />
          </div>
          <SubmitButton pendingText="Updating…">Set password</SubmitButton>
        </ActionForm>
      </section>

      {!isSelf ? (
        <section className="card">
          <h2 className="mb-1 font-semibold text-navy-900">{user.active ? "Deactivate account" : "Reactivate account"}</h2>
          <p className="mb-4 text-sm text-slate-600">
            {user.active
              ? "They will be logged out immediately and their assistant stops replying. Their history is kept."
              : "They will be able to log in again."}
          </p>
          <ActionForm
            action={setStaffActiveAction}
            confirm={user.active ? `Deactivate ${user.name}?` : undefined}
          >
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="active" value={user.active ? "false" : "true"} />
            <SubmitButton className={user.active ? "btn btn-danger" : "btn btn-gold"} pendingText="Updating…">
              {user.active ? "Deactivate" : "Reactivate"}
            </SubmitButton>
          </ActionForm>
        </section>
      ) : null}
    </>
  );
}
