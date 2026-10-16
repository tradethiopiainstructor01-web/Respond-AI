import { Types } from "mongoose";
import { requireUser } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { CHANNEL_LABELS, EXCEPTION_CHANNELS } from "@/lib/constants";
import { addExceptionAction, deleteExceptionAction } from "@/actions/exceptions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { Exception } from "@/models/Exception";

export default async function ExceptionsPage() {
  const user = await requireUser();
  await connectDB();
  const entries = await Exception.find({ userId: new Types.ObjectId(user.id) }).sort({ label: 1 }).lean();

  return (
    <>
      <PageHeader
        title="Exception list"
        description="Your assistant never replies to these contacts: no reply, no draft, no notification. Their messages stay for you to answer personally."
      />

      <section className="card mb-6">
        <h2 className="mb-4 font-semibold text-navy-900">Add a contact</h2>
        <ActionForm action={addExceptionAction} resetOnSuccess className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="label" className="label">Who is it?</label>
            <input id="label" name="label" maxLength={80} className="input" placeholder="e.g. CEO" />
          </div>
          <div>
            <label htmlFor="channel" className="label">Channel</label>
            <select id="channel" name="channel" defaultValue="all" className="input">
              {EXCEPTION_CHANNELS.map((c) => (
                <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="identifier" className="label">Identifier</label>
            <input id="identifier" name="identifier" required maxLength={200} className="input" placeholder="@username, email or phone" />
          </div>
          <div className="sm:col-span-3">
            <p className="hint mb-3">
              Telegram: numeric user ID or @username · Email: address · WhatsApp: phone number (0911…, +251 911… both work) · Facebook /
              Instagram: the sender ID shown in your message history. Add one entry per identifier; a person can have several.
            </p>
            <SubmitButton pendingText="Adding…">Add to exception list</SubmitButton>
          </div>
        </ActionForm>
      </section>

      {entries.length === 0 ? (
        <EmptyState>No exceptions yet. Most people add their CEO and COO first.</EmptyState>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr><th>Contact</th><th>Channel</th><th>Identifier</th><th className="sr-only">Actions</th></tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={String(e._id)}>
                  <td className="font-medium">{e.label || "—"}</td>
                  <td><Badge color={e.channel === "all" ? "gold" : "navy"}>{CHANNEL_LABELS[e.channel]}</Badge></td>
                  <td className="font-mono text-xs">{e.identifier}</td>
                  <td className="text-right">
                    <ActionForm action={deleteExceptionAction} confirm={`Remove ${e.label || e.identifier} from your exception list?`}>
                      <input type="hidden" name="id" value={String(e._id)} />
                      <SubmitButton className="btn btn-danger px-3 py-1 text-xs" pendingText="Removing…">Remove</SubmitButton>
                    </ActionForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
