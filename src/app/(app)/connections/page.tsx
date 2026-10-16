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
  const [telegram, companyAccounts] = await Promise.all([
    ChannelConnection.findOne({ userId: new Types.ObjectId(user.id), channel: "telegram" }).lean(),
    CompanyChannel.find({ channel: { $in: ["whatsapp", "facebook", "instagram"] } }, { channel: 1, assignedUserId: 1 }).lean(),
  ]);

  const telegramState: CardState = !telegramConfig
    ? isAdmin
      ? "available"
      : "not-configured"
    : telegram?.status === "active"
      ? "connected"
      : telegram?.status === "error"
        ? "attention"
        : externalIdsOf(telegram).telegramUserId
          ? "in-progress"
          : "available";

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
      description: "Reply to your private Telegram chats through Telegram Business. Requires Telegram Premium.",
      category: "messaging",
      href: "/connections/telegram",
      state: telegramState,
      note: !telegramConfig ? (isAdmin ? "Set up the company bot" : "Ask an admin to set up the bot") : "Personal account",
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
      description: "Connect your work Gmail with Google sign-in. Replies go in the same email thread.",
      category: "email",
      state: "coming-soon",
      note: "Personal account",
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
