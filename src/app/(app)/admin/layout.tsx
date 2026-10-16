import { requireAdmin } from "@/lib/authz";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  // Pages and actions also check this; the layout check keeps non-admins
  // from ever rendering admin UI.
  await requireAdmin();
  return children;
}
