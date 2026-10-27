import { Types } from "mongoose";
import { requireUser } from "@/lib/authz";
import { connectDB } from "@/lib/db";
import { getTelegramConfig } from "@/lib/telegram/api";
import { PageHeader } from "@/components/ui";
import { ChannelConnection, externalIdsOf } from "@/models/ChannelConnection";
import { CompanyChannel } from "@/models/CompanyChannel";
import { ChannelCatalog, type CardState, type CatalogCard } from "./catalog";

type MetaChannel = "whatsapp" | "facebook" | "instagram";

export default async function ChannelCatalogPage() {
  const user = await requireUser();
  const isAdmin = user.role === "admin";
  const telegramConfig = await getTelegramConfig();

  await connectDB();
  const [telegram, companyAccounts, gmail] = await Promise.all([
    ChannelConnection.findOne({ userId: new Types.ObjectId(user.id), channel: "telegram" }).lean(),
    CompanyChannel.find({ channel: { $in: ["whatsapp", "facebook", "instagram"] } }, { channel: 1, assignedUserId: 1 }).lean(),
    ChannelConnection.findOne({ userId: new Types.ObjectId(user.id), channel: "email", "externalIds.provider": "gmail" }).lean(),
  ]);

  const tg = externalIdsOf(telegram);
  const ownBot = tg.kind === "own";
  // Staff: their own bot. Admins: the company bot (Telegram Business).
  const telegramState: CardState = ownBot
    ? telegram?.status === "active"
      ? "connected"
      : "in-progress"
    : !isAdmin
      ? "available"
      : !telegramConfig
        ? "available"
        : telegram?.status === "active"
          ? "connected"
          : telegram?.status === "error"
            ? "attention"
            : tg.telegramUserId
              ? "in-progress"
              : "available";
  const telegramNote = ownBot
    ? `@${tg.botUsername}`
    : isAdmin
      ? telegramConfig
        ? "Company bot · Telegram Business"
        : "Set up the company bot"
      : "Your own bot · no Premium needed";

  // Company accounts: admins manage them; staff see the ones assigned to them.
  const meta = (channel: MetaChannel): { state: CardState; note: string } => {
    const all = companyAccounts.filter((a) => a.channel === channel);
    const mine = all.filter((a) => String(a.assignedUserId) === user.id);
    if (isAdmin) {
      return all.length ? { state: "connected", note: `${all.length} connected` } : { state: "available", note: "Company account" };
    }
    return mine.length ? { state: "connected", note: "Assigned to you" } : { state: "managed", note: "Company account" };
  };
  const whatsapp = meta("whatsapp");
  const facebook = meta("facebook");
  const instagram = meta("instagram");

  const cards: CatalogCard[] = [
    {
      key: "whatsapp",
      name: "WhatsApp Business Platform (API)",
      description: "Reply to customers on the company's WhatsApp Business number through Meta's Cloud API.",
      category: "messaging",
      href: "/connections/whatsapp",
      ...whatsapp,
    },
    {
      key: "telegram",
      name: "Telegram",
      description: isAdmin
        ? "The company bot, replying from your account through Telegram Business (Premium)."
        : "Your own Telegram bot: customers message it and your assistant replies. No Premium needed.",
      category: "messaging",
      href: "/connections/telegram",
      state: telegramState,
      note: telegramNote,
    },
    {
      key: "messenger",
      name: "Facebook Messenger",
      description: "Reply to messages sent to the company Facebook Page.",
      category: "messaging",
      href: "/connections/facebook",
      ...facebook,
    },
    {
      key: "instagram",
      name: "Instagram",
      description: "Reply to direct messages on the company Instagram professional account.",
      category: "messaging",
      href: "/connections/instagram",
      ...instagram,
    },
    {
      key: "gmail",
      name: "Gmail",
      description: "Sign in with Google. Your assistant drafts replies to new emails in the same thread; you check them and send.",
      category: "email",
      href: "/connections/gmail",
      state: !gmail ? "available" : gmail.status === "active" ? "connected" : "attention",
      note: gmail ? externalIdsOf(gmail).email ?? "Gmail" : "Personal account",
    },
    {
      key: "email",
      name: "Other email",
      description: "Connect any other mailbox (IMAP / SMTP), e.g. your company domain email.",
      category: "email",
      state: "coming-soon",
      note: "Personal account",
    },
  ];

  return (
    <>
      <PageHeader
        title="App Catalog"
        description="Connect the apps where your assistant should reply for you. Your exception list applies to every app."
      />
      <ChannelCatalog cards={cards} />
    </>
  );
}
