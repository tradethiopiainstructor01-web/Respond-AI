// The subset of Telegram Bot API types this app uses.
// Reference: https://core.telegram.org/bots/api

export type TgUser = {
  id: number;
  is_bot: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
};

export type TgChat = {
  id: number;
  type: "private" | "group" | "supergroup" | "channel";
  username?: string;
  first_name?: string;
  last_name?: string;
};

export type TgMessage = {
  message_id: number;
  date: number;
  chat: TgChat;
  from?: TgUser;
  text?: string;
  caption?: string;
  business_connection_id?: string;
  /** Set when a bot sent this message on behalf of the business account. */
  sender_business_bot?: TgUser;
  photo?: unknown;
  voice?: unknown;
  video?: unknown;
  video_note?: unknown;
  audio?: unknown;
  document?: unknown;
  sticker?: unknown;
  location?: unknown;
  contact?: unknown;
};

export type TgBusinessBotRights = {
  can_reply?: boolean;
  can_read_messages?: boolean;
};

export type TgBusinessConnection = {
  id: string;
  user: TgUser;
  user_chat_id: number;
  date: number;
  /** Bot API 9.0+ */
  rights?: TgBusinessBotRights;
  /** Before Bot API 9.0 */
  can_reply?: boolean;
  is_enabled: boolean;
};

export type TgUpdate = {
  update_id: number;
  message?: TgMessage;
  business_connection?: TgBusinessConnection;
  business_message?: TgMessage;
  edited_business_message?: TgMessage;
  deleted_business_messages?: unknown;
};

export type TgWebhookInfo = {
  url: string;
  pending_update_count: number;
  last_error_date?: number;
  last_error_message?: string;
  allowed_updates?: string[];
};
