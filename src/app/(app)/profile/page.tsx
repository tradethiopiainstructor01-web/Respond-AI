import { Types } from "mongoose";
import { requireUser } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { LANGUAGES, LANGUAGE_LABELS } from "@/lib/constants";
import { changeOwnPasswordAction, updateProfileAction } from "@/actions/profile";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PageHeader } from "@/components/ui";
import { AIKeySection } from "@/components/ai-key-section";
import { isPersonalUser } from "@/lib/ai/mode";
import { Profile } from "@/models/Profile";

export default async function ProfilePage() {
  const user = await requireUser();
  await connectDB();
  const profile = await Profile.findOne({ userId: new Types.ObjectId(user.id) }).lean();

  return (
    <>
      <PageHeader
        title="My profile"
        description="Your assistant uses this to reply the way you would. Only you (and the assistant) can see it."
      />

      <AIKeySection userId={user.id} />

      <section className="card mb-6">
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-slate-500">Name</dt><dd className="font-medium">{user.name}</dd></div>
          <div><dt className="text-slate-500">Job title</dt><dd className="font-medium">{user.jobTitle || "—"}</dd></div>
          <div><dt className="text-slate-500">Department</dt><dd className="font-medium">{user.department || "—"}</dd></div>
        </dl>
        <p className="mt-3 text-sm">
          Assistant mode:{" "}
          {isPersonalUser(user) ? (
            <strong>Personal use</strong>
          ) : (
            <strong>TradeEthiopia staff</strong>
          )}
          <span className="text-slate-500">
            {isPersonalUser(user)
              ? ". No job title or department, so your assistant never mentions TradeEthiopia and only uses My knowledge."
              : ". Your assistant introduces you at TradeEthiopia and uses company knowledge plus My knowledge."}
          </span>
        </p>
        <p className="hint mt-1">Name, job title and department are managed by an administrator.</p>
      </section>

      <section className="card mb-6">
        <ActionForm action={updateProfileAction} className="space-y-5">
          <div>
            <label htmlFor="responsibilities" className="label">My responsibilities</label>
            <textarea
              id="responsibilities"
              name="responsibilities"
              rows={6}
              maxLength={5000}
              defaultValue={profile?.responsibilities ?? ""}
              className="input"
              placeholder="e.g. I handle exhibitor registration for the Addis trade fair, answer questions about stand booking, and coordinate with logistics partners."
            />
            <p className="hint">What you do and what people usually contact you about.</p>
          </div>
          <div>
            <label htmlFor="toneNotes" className="label">Writing tone</label>
            <textarea
              id="toneNotes"
              name="toneNotes"
              rows={3}
              maxLength={2000}
              defaultValue={profile?.toneNotes ?? ""}
              className="input"
              placeholder="e.g. Friendly but formal. Address customers as 'Dear Sir/Madam' on email. Use 'Selam' when greeting in Amharic."
            />
          </div>
          <div>
            <label htmlFor="signature" className="label">Email signature</label>
            <textarea
              id="signature"
              name="signature"
              rows={3}
              maxLength={500}
              defaultValue={profile?.signature ?? ""}
              className="input font-mono text-xs"
              placeholder={"Best regards,\nYour Name\nTradeEthiopia Group"}
            />
          </div>
          <div className="max-w-xs">
            <label htmlFor="language" className="label">My main language</label>
            <select id="language" name="language" defaultValue={user.language} className="input">
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>{LANGUAGE_LABELS[l]}</option>
              ))}
            </select>
            <p className="hint">The assistant always replies in the sender&apos;s language.</p>
          </div>
          <SubmitButton>Save profile</SubmitButton>
        </ActionForm>
      </section>

      <section className="card">
        <h2 className="mb-4 font-semibold text-navy-900">Change password</h2>
        <ActionForm action={changeOwnPasswordAction} resetOnSuccess className="grid max-w-md gap-4">
          <div>
            <label htmlFor="currentPassword" className="label">Current password</label>
            <input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required className="input" />
          </div>
          <div>
            <label htmlFor="password" className="label">New password</label>
            <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required className="input" />
            <p className="hint">At least 10 characters.</p>
          </div>
          <div>
            <label htmlFor="confirm" className="label">Confirm new password</label>
            <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required className="input" />
          </div>
          <div>
            <SubmitButton>Change password</SubmitButton>
          </div>
        </ActionForm>
      </section>
    </>
  );
}
