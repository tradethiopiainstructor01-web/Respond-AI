import { Types } from "mongoose";
import { requireUser } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { TASK_STATUSES, TASK_STATUS_LABELS, type TaskStatus } from "@/lib/constants";
import { addTaskAction, deleteTaskAction, updateTaskAction } from "@/actions/profile";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, EmptyState, PageHeader, formatDateTime } from "@/components/ui";
import { Profile } from "@/models/Profile";

const STATUS_COLOR: Record<TaskStatus, "gray" | "navy" | "red" | "green"> = {
  todo: "gray",
  "in-progress": "navy",
  blocked: "red",
  done: "green",
};

function StatusSelect({ id, value }: { id: string; value?: TaskStatus }) {
  return (
    <select id={id} name="status" defaultValue={value ?? "todo"} className="input">
      {TASK_STATUSES.map((s) => (
        <option key={s} value={s}>{TASK_STATUS_LABELS[s]}</option>
      ))}
    </select>
  );
}

export default async function TasksPage() {
  const user = await requireUser();
  await connectDB();
  const profile = await Profile.findOne({ userId: new Types.ObjectId(user.id) }).lean();
  const tasks = (profile?.currentTasks ?? []).slice().sort((a, b) => +b.updatedAt - +a.updatedAt);

  return (
    <>
      <PageHeader
        title="My tasks"
        description="Keep this current so your assistant can tell people where things stand. It will never promise a deadline on your behalf."
      />

      <section className="card mb-6">
        <h2 className="mb-4 font-semibold text-navy-900">Add a task</h2>
        <ActionForm action={addTaskAction} resetOnSuccess className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <div>
            <label htmlFor="new-title" className="label">Title</label>
            <input id="new-title" name="title" required maxLength={200} className="input" placeholder="e.g. Prepare exhibitor list for Agri Expo" />
          </div>
          <div>
            <label htmlFor="new-status" className="label">Status</label>
            <StatusSelect id="new-status" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="new-notes" className="label">Notes</label>
            <textarea id="new-notes" name="notes" rows={2} maxLength={2000} className="input" />
          </div>
          <div>
            <SubmitButton pendingText="Adding…">Add task</SubmitButton>
          </div>
        </ActionForm>
      </section>

      {tasks.length === 0 ? (
        <EmptyState>No tasks yet.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {tasks.map((t) => {
            const id = String(t._id);
            return (
              <li key={id} className="card">
                <details>
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2">
                    <Badge color={STATUS_COLOR[t.status]}>{TASK_STATUS_LABELS[t.status]}</Badge>
                    <span className="font-medium">{t.title}</span>
                    <span className="ml-auto text-xs text-slate-500">Updated {formatDateTime(t.updatedAt)} · Edit</span>
                  </summary>
                  {t.notes ? <p className="mt-2 text-sm whitespace-pre-line text-slate-600">{t.notes}</p> : null}
                  <ActionForm action={updateTaskAction} className="mt-4 grid gap-3 border-t border-navy-50 pt-4 sm:grid-cols-[2fr_1fr]">
                    <input type="hidden" name="taskId" value={id} />
                    <div>
                      <label htmlFor={`title-${id}`} className="label">Title</label>
                      <input id={`title-${id}`} name="title" defaultValue={t.title} required maxLength={200} className="input" />
                    </div>
                    <div>
                      <label htmlFor={`status-${id}`} className="label">Status</label>
                      <StatusSelect id={`status-${id}`} value={t.status} />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor={`notes-${id}`} className="label">Notes</label>
                      <textarea id={`notes-${id}`} name="notes" defaultValue={t.notes} rows={2} maxLength={2000} className="input" />
                    </div>
                    <div>
                      <SubmitButton>Save</SubmitButton>
                    </div>
                  </ActionForm>
                  <ActionForm action={deleteTaskAction} confirm="Delete this task?" className="mt-2">
                    <input type="hidden" name="taskId" value={id} />
                    <SubmitButton className="btn btn-danger" pendingText="Deleting…">Delete task</SubmitButton>
                  </ActionForm>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
