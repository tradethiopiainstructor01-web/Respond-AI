// Shared enums – safe to import from both server and client code.

export const ROLES = ["admin", "staff"] as const;
export type Role = (typeof ROLES)[number];

export const LANGUAGES = ["en", "am"] as const;
export type Language = (typeof LANGUAGES)[number];
export const LANGUAGE_LABELS: Record<Language, string> = { en: "English", am: "Amharic (አማርኛ)" };

export const CHANNELS = ["telegram", "email", "whatsapp", "facebook", "instagram"] as const;
export type Channel = (typeof CHANNELS)[number];

export const EXCEPTION_CHANNELS = [...CHANNELS, "all"] as const;
export type ExceptionChannel = (typeof EXCEPTION_CHANNELS)[number];

export const CHANNEL_LABELS: Record<ExceptionChannel, string> = {
  telegram: "Telegram",
  email: "Email",
  whatsapp: "WhatsApp Business",
  facebook: "Facebook Page",
  instagram: "Instagram Business",
  all: "All channels",
};

export const TASK_STATUSES = ["todo", "in-progress", "blocked", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To do",
  "in-progress": "In progress",
  blocked: "Blocked",
  done: "Done",
};

export const HANDLED_BY = ["ai", "skipped-exception", "needs-human"] as const;
export type HandledBy = (typeof HANDLED_BY)[number];

export const CONNECTION_STATUSES = ["pending", "active", "disconnected", "error"] as const;
