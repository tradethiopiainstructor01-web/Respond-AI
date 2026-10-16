import { AppNav } from "@/components/nav";
import { requireUser } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { getGlobalSettings } from "@/lib/settings";
import { logoutAction } from "@/actions/auth";
import { User } from "@/models/User";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const isAdmin = user.role === "admin";
  const { aiEnabled: globalAi } = await getGlobalSettings();

  let pending = 0;
  if (isAdmin) {
    await connectDB();
    pending = await User.countDocuments({ approvalStatus: "pending" });
  }

  const footer = (
    <div className="text-sm">
      <p className="font-semibold">{user.name}</p>
      <p className="truncate text-xs text-navy-100">{user.email}</p>
      {user.department ? <p className="text-xs text-gold-400">{user.department}</p> : null}
      <form action={logoutAction} className="mt-3">
        <button type="submit" className="text-xs font-semibold text-gold-400 hover:text-gold-100">
          Log out
        </button>
      </form>
    </div>
  );

  return (
    <div className="min-h-screen">
      <AppNav isAdmin={isAdmin} footer={footer} badges={pending ? { "/dashboard": pending, "/admin/staff": pending } : {}} />
      <div className="md:pl-60">
        {!globalAi ? (
          <div className="bg-gold-100 px-4 py-2 text-center text-sm text-navy-900">
            AI replies are currently <strong>paused for the whole company</strong> by an administrator.
          </div>
        ) : null}
        <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
