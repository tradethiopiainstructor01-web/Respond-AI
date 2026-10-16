"use server";

import { revalidatePath } from "next/cache";
import { Types } from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { requireAdmin } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { GraphError, verifyFacebookPage, verifyInstagramAccount, verifyWhatsAppNumber } from "@/lib/meta/graph";
import { objectId, parseForm, type ActionState } from "@/lib/validation";
import { CompanyChannel } from "@/models/CompanyChannel";
import { User } from "@/models/User";

const META_CHANNELS = ["whatsapp", "facebook", "instagram"] as const;
type MetaChannel = (typeof META_CHANNELS)[number];

const numericId = (label: string) => z.string().trim().regex(/^\d{5,30}$/, `${label} should be a number (digits only)`);
const token = z.string().trim().min(20, "Paste the full access token").max(2000);

const Schemas = {
  whatsapp: z.object({ phoneNumberId: numericId("Phone number ID"), wabaId: numericId("WhatsApp Business Account ID"), token, assignedUserId: objectId }),
  facebook: z.object({ pageId: numericId("Page ID"), token, assignedUserId: objectId }),
  instagram: z.object({ igUserId: numericId("Instagram account ID"), token, assignedUserId: objectId }),
};

const PATHS: Record<MetaChannel, string> = {
  whatsapp: "/connections/whatsapp",
  facebook: "/connections/facebook",
  instagram: "/connections/instagram",
};

function parseChannel(v: FormDataEntryValue | null): MetaChannel | null {
  return META_CHANNELS.includes(v as MetaChannel) ? (v as MetaChannel) : null;
}

async function activeUserExists(id: string) {
  return Boolean(await User.exists({ _id: id, active: true }));
}

export async function connectMetaChannelAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const channel = parseChannel(formData.get("channel"));
  if (!channel) return { ok: false, message: "Unknown channel." };

  await connectDB();
  let name: string;
  let externalIds: Record<string, string>;
  let assignedUserId: string;
  let accessToken: string;

  try {
    if (channel === "whatsapp") {
      const { ok, data, error } = parseForm(Schemas.whatsapp, formData);
      if (!ok) return { ok: false, message: error };
      const info = await verifyWhatsAppNumber(data.phoneNumberId, data.token);
      name = info.verified_name ? `${info.verified_name} (${info.display_phone_number})` : info.display_phone_number;
      externalIds = { phoneNumberId: data.phoneNumberId, wabaId: data.wabaId, displayPhone: info.display_phone_number };
      ({ assignedUserId, token: accessToken } = data);
    } else if (channel === "facebook") {
      const { ok, data, error } = parseForm(Schemas.facebook, formData);
      if (!ok) return { ok: false, message: error };
      const info = await verifyFacebookPage(data.pageId, data.token);
      name = info.name;
      externalIds = { pageId: data.pageId };
      ({ assignedUserId, token: accessToken } = data);
    } else {
      const { ok, data, error } = parseForm(Schemas.instagram, formData);
      if (!ok) return { ok: false, message: error };
      const info = await verifyInstagramAccount(data.igUserId, data.token);
      name = `@${info.username}`;
      externalIds = { igUserId: data.igUserId, username: info.username };
      ({ assignedUserId, token: accessToken } = data);
    }
  } catch (err) {
    if (err instanceof GraphError) return { ok: false, message: err.message };
    throw err;
  }

  if (!(await activeUserExists(assignedUserId))) return { ok: false, message: "Choose an active staff member." };

  // The same number/page connected again replaces the old entry (e.g. a new token).
  const key = channel === "whatsapp" ? "phoneNumberId" : channel === "facebook" ? "pageId" : "igUserId";
  await CompanyChannel.updateOne(
    { channel, [`externalIds.${key}`]: externalIds[key] },
    {
      $set: {
        channel,
        name,
        externalIds,
        encryptedToken: encrypt(accessToken),
        assignedUserId: new Types.ObjectId(assignedUserId),
        status: "pending",
        statusNote: "Verified. Receiving and replying to messages will be switched on in Phase 4.",
        createdBy: new Types.ObjectId(admin.id),
      },
    },
    { upsert: true },
  );
  await audit(admin, `${channel}.connected`, { type: "companyChannel", id: externalIds[key] }, name);
  revalidatePath("/connections", "layout");
  return { ok: true, message: `${name} verified and saved.` };
}

export async function assignMetaChannelAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = objectId.safeParse(formData.get("id"));
  const userId = objectId.safeParse(formData.get("assignedUserId"));
  if (!id.success || !userId.success) return { ok: false, message: "Invalid selection." };

  await connectDB();
  if (!(await activeUserExists(userId.data))) return { ok: false, message: "Choose an active staff member." };
  const doc = await CompanyChannel.findOneAndUpdate(
    { _id: id.data, channel: { $in: META_CHANNELS } },
    { assignedUserId: new Types.ObjectId(userId.data) },
  );
  if (!doc) return { ok: false, message: "Account not found." };
  await audit(admin, `${doc.channel}.reassigned`, { type: "companyChannel", id: id.data }, doc.name);
  revalidatePath(PATHS[doc.channel as MetaChannel]);
  return { ok: true, message: "Saved." };
}

export async function removeMetaChannelAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = objectId.safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "Invalid account." };

  await connectDB();
  const doc = await CompanyChannel.findOneAndDelete({ _id: id.data, channel: { $in: META_CHANNELS } });
  if (!doc) return { ok: false, message: "Account not found." };
  await audit(admin, `${doc.channel}.removed`, { type: "companyChannel", id: id.data }, doc.name);
  revalidatePath("/connections", "layout");
  return { ok: true, message: "Removed." };
}
