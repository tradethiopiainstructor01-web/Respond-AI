import { requireAdmin } from "@/lib/authz";
import { getGlobalSettings } from "@/lib/settings";
import { setGlobalAiAction } from "@/actions/settings";
import { AiToggle } from "@/components/ai-toggle";
import { PageHeader } from "@/components/ui";

export default async function SettingsPage() {
  await requireAdmin();
  const { aiEnabled } = await getGlobalSettings();

  return (
    <>
      <PageHeader title="Global settings" />
      <section className="card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-navy-900">AI replies for the whole company</h2>
            <p className="max-w-xl text-sm text-slate-600">
              The master switch. When paused, no assistant replies to anything, whatever each person&apos;s own setting is. Use it if
              something goes wrong.
            </p>
          </div>
          <AiToggle enabled={aiEnabled} action={setGlobalAiAction} onLabel="Turn AI replies on" offLabel="Pause all AI replies" />
        </div>
      </section>
    </>
  );
}
