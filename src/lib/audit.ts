import "server-only";
import { connectDB } from "./db";
import { AuditLog } from "@/models/AuditLog";

type Actor = { id: string; name: string } | null;

export async function audit(
  actor: Actor,
  action: string,
  target: { type?: string; id?: string } = {},
  details = "",
): Promise<void> {
  try {
    await connectDB();
    await AuditLog.create({
      actorId: actor?.id,
      actorName: actor?.name ?? "system",
      action,
      targetType: target.type ?? "",
      targetId: target.id ?? "",
      details: details.slice(0, 1000),
    });
  } catch (err) {
    // Never let logging break the action itself.
    console.error("audit log failed", err);
  }
}
