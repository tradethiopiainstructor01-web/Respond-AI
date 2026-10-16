import Link from "next/link";
import { requireAdmin } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { EmptyState, PageHeader, formatDateTime } from "@/components/ui";
import { AuditLog } from "@/models/AuditLog";

const PAGE_SIZE = 50;

export default async function LogsPage({ searchParams }: PageProps<"/admin/logs">) {
  await requireAdmin();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  await connectDB();
  const [logs, total] = await Promise.all([
    AuditLog.find().sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    AuditLog.countDocuments(),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHeader title="Activity log" description="Who did what, and when. Times are Addis Ababa time." />
      {logs.length === 0 ? (
        <EmptyState>No activity yet.</EmptyState>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr><th>When</th><th>Who</th><th>Action</th><th>Details</th></tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={String(l._id)}>
                  <td className="whitespace-nowrap text-xs text-slate-500">{formatDateTime(l.createdAt)}</td>
                  <td className="whitespace-nowrap">{l.actorName}</td>
                  <td className="font-mono text-xs whitespace-nowrap">{l.action}</td>
                  <td className="text-slate-600">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 ? (
        <nav className="mt-6 flex items-center justify-between text-sm" aria-label="Pagination">
          {page > 1 ? <Link href={`/admin/logs?page=${page - 1}`} className="btn btn-ghost">Newer</Link> : <span />}
          <span className="text-slate-500">Page {page} of {pages}</span>
          {page < pages ? <Link href={`/admin/logs?page=${page + 1}`} className="btn btn-ghost">Older</Link> : <span />}
        </nav>
      ) : null}
    </>
  );
}
