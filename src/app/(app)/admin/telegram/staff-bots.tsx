import { connectDB } from "@/lib/db";
import { adminDisconnectOwnBotAction } from "@/actions/own-bot";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, EmptyState, formatDateTime } from "@/components/ui";
import { ChannelConnection, externalIdsOf } from "@/models/ChannelConnection";
import { User } from "@/models/User";

/** Admin list of every staff member's own Telegram bot, with a disconnect button. */
export async function StaffBots() {
  await connectDB();
  const bots = await ChannelConnection.find({ channel: "telegram", "externalIds.kind": "own" }).sort({ updatedAt: -1 }).lean();
  const users = await User.find({ _id: { $in: bots.map((b) => b.userId) } }, { name: 1, department: 1 }).lean();
  const userOf = new Map(users.map((u) => [String(u._id), u]));

  return (
    <section className="mb-6">
      <h2 className="mb-1 font-semibold text-navy-900">Staff bots</h2>
      <p className="mb-3 text-sm text-slate-600">Bots that staff connected themselves. Customers message these bots directly.</p>
      {bots.length === 0 ? (
        <EmptyState>No staff bots yet.</EmptyState>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr><th>Staff member</th><th>Bot</th><th>Status</th><th>Since</th><th className="sr-only">Actions</th></tr>
            </thead>
            <tbody>
              {bots.map((b) => {
                const ext = externalIdsOf(b);
                const owner = userOf.get(String(b.userId));
                return (
                  <tr key={String(b._id)}>
                    <td>
                      <p className="font-medium">{owner?.name ?? "Unknown"}</p>
                      <p className="text-xs text-slate-500">{owner?.department || "—"}</p>
                    </td>
                    <td>
                      <a href={`https://t.me/${ext.botUsername}`} target="_blank" rel="noopener noreferrer" className="font-mono text-xs text-navy-700 underline">
                        @{ext.botUsername}
                      </a>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {b.status === "active" ? <Badge color="green">Live</Badge> : <Badge color="gold">Not live</Badge>}
                        {ext.businessStatus === "active" ? <Badge color="navy">Business mode</Badge> : null}
                      </div>
                    </td>
                    <td className="text-xs whitespace-nowrap text-slate-500">{formatDateTime(b.createdAt)}</td>
                    <td className="text-right">
                      <ActionForm action={adminDisconnectOwnBotAction} confirm={`Disconnect @${ext.botUsername}?`}>
                        <input type="hidden" name="id" value={String(b._id)} />
                        <SubmitButton className="btn btn-danger px-3 py-1 text-xs" pendingText="…">Disconnect</SubmitButton>
                      </ActionForm>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
