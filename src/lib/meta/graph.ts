import "server-only";

// Minimal Meta Graph API client, used to verify account details an admin
// pastes in before they're saved. Message sending/receiving comes in Phase 4.

export const GRAPH_VERSION = process.env.META_GRAPH_VERSION || "v23.0";

export class GraphError extends Error {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(message);
  }
}

export async function graphGet<T>(path: string, token: string, fields: string): Promise<T> {
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(path)}?fields=${encodeURIComponent(fields)}`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch {
    throw new GraphError("Could not reach Meta. Check the internet connection and try again.");
  }
  const json = (await res.json().catch(() => null)) as (T & { error?: undefined }) | { error?: { message?: string; code?: number } } | null;
  if (!res.ok || !json || json.error) {
    const err = json?.error;
    throw new GraphError(friendly(err?.message ?? `HTTP ${res.status}`, err?.code), err?.code);
  }
  return json as T;
}

function friendly(message: string, code?: number): string {
  if (code === 190) return "Meta rejected the access token (expired or invalid). Create a new one and try again.";
  if (code === 100) return `Meta couldn't find that ID with this token. Check the ID and that the token has access to it. (${message})`;
  if (code === 10 || code === 200) return `The token is missing a permission. (${message})`;
  return `Meta said: ${message}`;
}

export async function verifyWhatsAppNumber(phoneNumberId: string, token: string) {
  return graphGet<{ id: string; display_phone_number: string; verified_name?: string; quality_rating?: string }>(
    phoneNumberId,
    token,
    "display_phone_number,verified_name,quality_rating",
  );
}

export async function verifyFacebookPage(pageId: string, token: string) {
  return graphGet<{ id: string; name: string }>(pageId, token, "name");
}

export async function verifyInstagramAccount(igUserId: string, token: string) {
  return graphGet<{ id: string; username: string; name?: string }>(igUserId, token, "username,name");
}
