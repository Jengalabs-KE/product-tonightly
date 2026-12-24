// Server only: the demo plans the /view-as page lists, read from the API as the demo organiser.
// Called only after the staging gate (viewAsAllowed). The organiser's session is kept in this server's
// memory, so a page load does not sign in again (sign-in is rate limited per IP). No token reaches
// the browser.
import { ApiCallError, createClient, type Client } from "@tonightly/contracts";
import { API_URL_SERVER } from "../lib/config";
import { DEMO_CODE, DEMO_PEOPLE, TITLE_PREFIX, VIEW_AS_CLOSED, type DemoPlan } from "./viewas";

const STAGE_ORDER = ["draft", "gathering", "voting", "locked", "booking", "booked", "happened", "cancelled", "expired"];

let held: { token: string; until: number } | null = null;

async function organiserToken(api: Client): Promise<string> {
  if (held && held.until > Date.now()) return held.token;
  const phone = DEMO_PEOPLE.organiser.phone;
  const start = await api.call("otpStart", { body: { phone, deviceId: "demo-view-as-page" } });
  if (start.codeKind === "invite") throw new Error(VIEW_AS_CLOSED);
  const s = await api.call("otpVerify", { body: { phone, code: DEMO_CODE, deviceId: "demo-view-as-page", platform: "web" } });
  held = { token: s.accessToken, until: Date.parse(s.expiresAt) - 60_000 };
  return s.accessToken;
}

/** The database keeps this label on demo people's names, and takes it off anyone else's (pt3). */
const isDemoPerson = (m: { firstName: string | null }): boolean => /\(demo\)$/.test(m.firstName ?? "");

/** The API's 400 for a plan of the older kind. Nobody can join one as a guest (that answers 404), so it has none. */
const hasNoGuestList = (e: unknown): boolean =>
  e instanceof ApiCallError && e.status === 400 && e.message === "Guests are for group-loop Plans only.";

async function guestCount(api: Client, planId: string): Promise<number> {
  try {
    return (await api.call("listPlanGuests", { params: { planId } })).guests.length;
  } catch (e) {
    if (hasNoGuestList(e)) return 0;
    throw e;
  }
}

/**
 * Each demo plan still at the stage its title names, in stage order (newest first on a tie). A plan
 * that anyone but the demo people has joined, such as a tester with the link, is not shown. Guests
 * with no account are not in `members`: any guest at all, let in or not, hides the plan.
 */
export async function loadDemoPlans(baseUrl: string = API_URL_SERVER, fetchImpl: typeof fetch = fetch): Promise<DemoPlan[]> {
  const bare = createClient({ baseUrl, fetch: fetchImpl });
  const token = await organiserToken(bare);
  const api = createClient({ baseUrl, fetch: fetchImpl, getToken: () => token });
  const { plans } = await api.call("listPlans", { query: {} });
  const seen = new Set<string>();
  const out: DemoPlan[] = [];
  for (const p of plans) {
    if (p.myRole !== "organiser" || !p.title?.startsWith(TITLE_PREFIX)) continue;
    const stage = p.title.slice(TITLE_PREFIX.length);
    if (stage !== p.status || seen.has(stage)) continue;
    const { plan } = await api.call("getPlan", { params: { planId: p.id } });
    if (!plan.members.every(isDemoPerson)) continue;
    if (await guestCount(api, p.id)) continue;
    seen.add(stage);
    out.push({ id: p.id, title: p.title, stage, linkCode: plan.linkCode });
  }
  return out.sort((a, b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage));
}

/** For tests: forget the held session. */
export function forgetDemoSession(): void {
  held = null;
}
