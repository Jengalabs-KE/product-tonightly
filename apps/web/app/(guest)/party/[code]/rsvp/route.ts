/**
 * LOCAL MOCK endpoint for the party page, standing in for B31's routes (see _lib/party.ts).
 * 404 unless GUEST_PARTY_MOCK=1. The caller is identified by asking the real API who the bearer
 * token belongs to (getMe), so the mock keeps the same sign-in as the real thing.
 */
import { ApiCallError, createClient } from "@tonightly/contracts";
import { loadPartyMock, partyMockOn } from "../../../_lib/party-mock-gate";
import { rsvpProblem, type RsvpAnswer, type RsvpBody } from "../../../_lib/party";

type Ctx = { params: Promise<{ code: string }> };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const err = (status: number, code: string, message: string) => json({ error: { code, message } }, status);

async function whoIs(req: Request): Promise<string | null> {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const api = createClient({
    baseUrl: process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5185",
    getToken: () => auth.slice(7),
  });
  try {
    return (await api.call("getMe")).id;
  } catch (e) {
    if (e instanceof ApiCallError && e.status === 401) return null;
    throw e;
  }
}

export async function GET(req: Request, { params }: Ctx) {
  if (!partyMockOn()) return err(404, "not_found", "Not found.");
  const { code } = await params;
  const who = await whoIs(req);
  if (!who) return err(401, "unauthorised", "Sign in first.");
  const { mockView } = await loadPartyMock();
  const v = mockView(code, who);
  return v ? json(v) : err(404, "not_found", "This link has expired.");
}

export async function PUT(req: Request, { params }: Ctx) {
  if (!partyMockOn()) return err(404, "not_found", "Not found.");
  const { code } = await params;
  const who = await whoIs(req);
  if (!who) return err(401, "unauthorised", "Sign in first.");
  const raw = (await req.json().catch(() => null)) as Partial<RsvpBody> | null;
  const answers: RsvpAnswer[] = ["going", "maybe", "cant"];
  if (!raw || !answers.includes(raw.answer as RsvpAnswer) || typeof raw.answers !== "object" || raw.answers === null
    || !Number.isInteger(raw.plusOnes) || typeof raw.confirmed18Plus !== "boolean"
    || Object.values(raw.answers).some((a) => typeof a !== "string"))
    return err(400, "bad_request", "That RSVP is missing something.");
  const { mockRsvp, mockView } = await loadPartyMock();
  const view = mockView(code, who);
  if (!view) return err(404, "not_found", "This link has expired.");
  const body = raw as RsvpBody;
  const problem = rsvpProblem(view.party, body);
  if (problem) return err(400, "bad_request", problem);
  return json(mockRsvp(code, who, body));
}
