import { requireAdmin } from "@/lib/authz";
import { getGlobalSettings } from "@/lib/settings";
import { saveTelegramWelcomeAction, setGlobalAiAction, setTelegramWelcomeAction } from "@/actions/settings";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AiToggle } from "@/components/ai-toggle";
import { PageHeader } from "@/components/ui";

export default async function SettingsPage() {
  await requireAdmin();
  const { aiEnabled, telegramWelcome } = await getGlobalSettings();

  return (
    <>
      <PageHeader title="Global settings" />
      <section className="card mb-6">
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

      <section className="card">
        <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-semibold text-navy-900">Telegram welcome message</h2>
            <p className="max-w-xl text-sm text-slate-600">
              When on, every <strong>new</strong> Telegram contact of a TradeEthiopia staff account gets this message <strong>once</strong>. After
              that the AI <strong>doesn&apos;t reply on Telegram</strong>: messages are saved and flagged for the staff member to answer
              personally. Personal-use accounts and contacts on exception lists are not affected.
            </p>
          </div>
          <AiToggle
            enabled={telegramWelcome.enabled}
            action={setTelegramWelcomeAction}
            onLabel="Turn on"
            offLabel="Turn off"
          />
        </div>
        <ActionForm action={saveTelegramWelcomeAction} className="space-y-4">
          <div>
            <label htmlFor="welcome-text" className="label">Message</label>
            <textarea
              id="welcome-text"
              name="text"
              rows={16}
              maxLength={4000}
              required
              defaultValue={telegramWelcome.text}
              className="input font-mono text-xs leading-relaxed"
            />
            <p className="hint">Plain text. Links are clickable in Telegram. Max 4,000 characters.</p>
          </div>
          <SubmitButton>Save text</SubmitButton>
        </ActionForm>
      </section>
    </>
  );
}
