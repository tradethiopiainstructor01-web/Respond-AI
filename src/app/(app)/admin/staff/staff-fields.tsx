import { LANGUAGES, LANGUAGE_LABELS } from "@/lib/constants";

type Values = {
  name?: string;
  email?: string;
  role?: string;
  department?: string;
  jobTitle?: string;
  language?: string;
};

/** Shared fields for the create and edit staff forms. */
export function StaffFields({ values = {}, idPrefix, departments }: { values?: Values; idPrefix: string; departments: string[] }) {
  const id = (f: string) => `${idPrefix}-${f}`;
  const current = values.department ?? "";
  return (
    <>
      <div>
        <label htmlFor={id("name")} className="label">Full name</label>
        <input id={id("name")} name="name" required maxLength={120} defaultValue={values.name} className="input" />
      </div>
      <div>
        <label htmlFor={id("email")} className="label">Work email (login)</label>
        <input id={id("email")} name="email" type="email" required defaultValue={values.email} className="input" />
      </div>
      <div>
        <label htmlFor={id("jobTitle")} className="label">Job title</label>
        <input id={id("jobTitle")} name="jobTitle" maxLength={120} defaultValue={values.jobTitle} className="input" />
      </div>
      <div>
        <label htmlFor={id("department")} className="label">Department</label>
        <select id={id("department")} name="department" defaultValue={current} className="input">
          <option value="">None (personal use if job title is empty too)</option>
          {current && !departments.includes(current) ? <option value={current}>{current}</option> : null}
          {departments.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={id("role")} className="label">Role</label>
        <select id={id("role")} name="role" defaultValue={values.role ?? "staff"} className="input">
          <option value="staff">Staff</option>
          <option value="admin">Admin</option>
        </select>
      </div>
      <div>
        <label htmlFor={id("language")} className="label">Main language</label>
        <select id={id("language")} name="language" defaultValue={values.language ?? "en"} className="input">
          {LANGUAGES.map((l) => (
            <option key={l} value={l}>{LANGUAGE_LABELS[l]}</option>
          ))}
        </select>
      </div>
    </>
  );
}
