/**
 * The party page's calls. TEMPORARY: talks to the local mock (./party/<code>/rsvp) because
 * packages/contracts has no party routes yet. Replace with the contracts client when B31 adds
 * partyPreview, getMyParty and rsvpParty (STATUS.md request). Errors use the same shape as the API.
 */
import { getToken, refreshAccess } from "./api";
import type { PartyView, RsvpBody } from "./party";

export class PartyCallError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = "PartyCallError";
  }
}

async function send(code: string, method: "GET" | "PUT", body?: RsvpBody, retried = false): Promise<PartyView> {
  const token = retried ? await refreshAccess() : await getToken();
  let res: Response;
  try {
    res = await fetch(`/party/${encodeURIComponent(code)}/rsvp`, {
      method,
      headers: { accept: "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new PartyCallError(0, "network", "We can't reach the internet. Check your connection and try again.");
  }
  // A refused token gets one refresh and one retry, like every other call.
  if (res.status === 401 && !retried && token) return send(code, method, body, true);
  const json = (await res.json().catch(() => null)) as (PartyView & { error?: { code: string; message: string } }) | null;
  if (!res.ok || !json) throw new PartyCallError(res.status, json?.error?.code ?? "internal", json?.error?.message ?? "That didn't work on our side. Try again in a moment.");
  return json;
}

export const partyClient = {
  view: (code: string) => send(code, "GET"),
  rsvp: (code: string, body: RsvpBody) => send(code, "PUT", body),
};
