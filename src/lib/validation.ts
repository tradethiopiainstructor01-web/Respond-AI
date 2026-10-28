import { z } from "zod";
import { CHANNELS, EXCEPTION_CHANNELS, LANGUAGES, ROLES, TASK_STATUSES } from "./constants";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address"));
const text = (max: number) => z.string().trim().max(max, `Must be at most ${max} characters`);
const required = (label: string, max: number) => text(max).min(1, `${label} is required`);
const checkbox = z.unknown().transform((v) => v === "on" || v === "true");
const newPassword = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(200, "Password is too long");

export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");

export const LoginSchema = z.object({
  email,
  password: z.string().min(1).max(200),
});

export const StaffCreateSchema = z.object({
  name: required("Name", 120),
  email,
  password: newPassword,
  role: z.enum(ROLES),
  department: text(120),
  jobTitle: text(120),
  language: z.enum(LANGUAGES),
});

export const StaffUpdateSchema = z.object({
  id: objectId,
  name: required("Name", 120),
  email,
  role: z.enum(ROLES),
  department: text(120),
  jobTitle: text(120),
  language: z.enum(LANGUAGES),
  aiEnabled: checkbox,
});

export const SignupSchema = z
  .object({
    name: required("Full name", 120),
    email,
    // Empty = personal use (together with an empty job title).
    department: text(120),
    jobTitle: text(120),
    password: newPassword,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export const DepartmentNameSchema = required("Department name", 60);

export const ResetPasswordSchema = z.object({ id: objectId, password: newPassword });

export const ChangeOwnPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    password: newPassword,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export const KnowledgeSchema = z.object({
  title: required("Title", 200),
  category: text(80).transform((v) => v || "General"),
  content: required("Content", 150_000),
});

export const KnowledgeUploadSchema = z.object({
  title: text(200),
  category: text(80).transform((v) => v || "General"),
});

export const ProfileSchema = z.object({
  responsibilities: text(5_000),
  toneNotes: text(2_000),
  signature: text(500),
  language: z.enum(LANGUAGES),
});

export const TaskSchema = z.object({
  title: required("Title", 200),
  status: z.enum(TASK_STATUSES),
  notes: text(2_000),
});

export const ExceptionSchema = z.object({
  channel: z.enum(EXCEPTION_CHANNELS),
  identifier: required("Identifier", 200),
  label: text(80),
});

export const TestAssistantSchema = z.object({
  channel: z.enum(CHANNELS),
  senderId: required("Sender", 200),
  senderName: text(120),
  text: required("Message", 4_000),
});

export type ActionState = { ok: boolean; message: string } | null;

/** Parse FormData with a Zod schema; returns the first error as a message. */
export function parseForm<S extends z.ZodType>(
  schema: S,
  formData: FormData,
  extra: Record<string, unknown> = {},
): { ok: true; data: z.infer<S>; error?: undefined } | { ok: false; data?: undefined; error: string } {
  const raw: Record<string, unknown> = { ...Object.fromEntries(formData), ...extra };
  const result = schema.safeParse(raw);
  if (!result.success) return { ok: false, error: result.error.issues[0]?.message ?? "Invalid input" };
  return { ok: true, data: result.data };
}
