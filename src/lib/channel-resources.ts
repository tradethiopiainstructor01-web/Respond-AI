import type { Resource } from "@/components/setup-layout";

// "Additional Resources" links shown on each channel's setup page.

export const TELEGRAM_RESOURCES: Resource[] = [
  { label: "What is Telegram Business?", href: "https://telegram.org/blog/telegram-business" },
  { label: "Creating a bot with @BotFather", href: "https://core.telegram.org/bots/features#botfather" },
  { label: "Telegram Premium", href: "https://telegram.org/faq_premium" },
];

export const GMAIL_RESOURCES: Resource[] = [
  { label: "See which apps can access your Google account", href: "https://myaccount.google.com/connections" },
  { label: "Gmail API overview", href: "https://developers.google.com/workspace/gmail/api/guides" },
];

export const WHATSAPP_RESOURCES: Resource[] = [
  { label: "Everything you need to know about the WhatsApp Cloud API", href: "https://developers.facebook.com/docs/whatsapp/cloud-api/get-started" },
  { label: "WhatsApp pricing", href: "https://developers.facebook.com/docs/whatsapp/pricing" },
  { label: "Create a permanent access token (System User)", href: "https://developers.facebook.com/docs/whatsapp/business-management-api/get-started" },
];

export const FACEBOOK_RESOURCES: Resource[] = [
  { label: "Messenger Platform overview", href: "https://developers.facebook.com/docs/messenger-platform" },
  { label: "Page access tokens", href: "https://developers.facebook.com/docs/pages-api/getting-started" },
];

export const INSTAGRAM_RESOURCES: Resource[] = [
  { label: "Instagram messaging overview", href: "https://developers.facebook.com/docs/instagram-platform" },
  { label: "Switch to an Instagram professional account", href: "https://help.instagram.com/502981923235522" },
];
