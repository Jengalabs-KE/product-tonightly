/**
 * While the full venue terms have blanks, nobody can accept them: the server refuses both ways in,
 * and nothing is filed. Turning booking requests on is refused too, and no record names the draft.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { VENUE_TERMS, VENUE_TERMS_VERSION } from "@tonightly/contracts";
import { api, signIn, venueWithNumber, waEnv, waNumber, type WaEnv } from "./wa-helpers";

const LINE = "Our venue terms are not final yet; we will write to you";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => {
  await e.close();
});

const filed = async (userId: string) =>
  (await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.venue_claims where user_id = ${userId}`)[0]!.n;

describe("venue terms still a draft", () => {
  it("refuses a venue claim, by every method", async () => {
    const v = await venueWithNumber(e);
    const m = await signIn(e);
    for (const body of [
      { method: "code", role: "owner" },
      { method: "site_link", role: "manager", siteLink: "https://example.com/tonightly" },
      { method: "documents", role: "owner", documentPaths: [`${m.userId}/licence.pdf`] },
    ]) {
      const r = await api(m, "POST", "/venue-claims", { placeId: v.placeId, termsVersion: "VT-1", ...body });
      expect(r.status).toBe(409);
      expect(r.json.error.message).toBe(LINE);
    }
    expect(await filed(m.userId)).toBe(0);
  });

  it("refuses a claim request from the place page", async () => {
    const v = await venueWithNumber(e);
    const m = await signIn(e);
    const r = await api(m, "POST", `/places/${v.placeId}/claim-requests`, { role: "owner", link: "https://example.com/about", termsVersion: "VT-1" });
    expect(r.status).toBe(409);
    expect(r.json.error.message).toBe(LINE);
    expect(await filed(m.userId)).toBe(0);
  });
});

/** Runs with the terms final, then closes them again. */
async function whenFinal<T>(run: () => Promise<T>): Promise<T> {
  VENUE_TERMS.final = true;
  try {
    return await run();
  } finally {
    VENUE_TERMS.final = false;
  }
}

/** A venue claimed and verified before the switch. */
async function claimedBefore(bookings = false) {
  const v = await venueWithNumber(e);
  const owner = await signIn(e);
  const claimId = await whenFinal(async () => {
    const c = await api(owner, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: bookings });
    await e.say(v.digits, `CLAIM ${c.json.whatsappCode.code}`, { venueLine: true });
    return c.json.claim.id as string;
  });
  return { ...v, owner, claimId };
}

const yes = (digits: string, extra: object = {}) => ({ whatsappNumber: `+${digits}`, termsVersion: VENUE_TERMS_VERSION, agree: true, termsAccepted: true, ...extra });
const optins = (placeId: string) => e.admin.sql<{ evidenceRef: string; optedOutAt: Date | null }[]>`
  select evidence_ref, opted_out_at from public.venue_messaging_optins where place_id = ${placeId}`;
const optinCodes = (placeId: string) => e.admin.sql<{ termsVersion: string }[]>`
  select terms_version from public.whatsapp_claim_codes where place_id = ${placeId} and purpose = 'optin'`;
const consents = (digits: string) => e.admin.sql<{ evidenceRef: string | null }[]>`
  select evidence_ref from public.whatsapp_consent_log where phone_hash = ${e.rt.gateway!.ctx.hasher.hash(digits)} and kind = 'venue_booking_requests' and granted`;

describe("turning booking requests on while the terms are a draft", () => {
  afterEach(() => void (VENUE_TERMS.final = false));

  it("is refused with the line and stores nothing, for the proven number and for a new one", async () => {
    const v = await claimedBefore();
    for (const digits of [v.digits, waNumber()]) {
      for (const body of [yes(digits), yes(digits, { termsAccepted: undefined })]) {
        const r = await api(v.owner, "PUT", `/venues/${v.placeId}/whatsapp`, body);
        expect(r.status).toBe(409);
        expect(r.json.error.message).toBe(LINE);
      }
    }
    await e.drain();
    expect(await optins(v.placeId)).toHaveLength(0);
    expect(await optinCodes(v.placeId)).toHaveLength(0);
    expect(await consents(v.digits)).toHaveLength(0);
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(false);
  });

  it("a booking-number code from before the switch is refused with the line and stores nothing", async () => {
    const v = await claimedBefore();
    const digits = waNumber();
    const p = await whenFinal(() => api(v.owner, "PUT", `/venues/${v.placeId}/whatsapp`, yes(digits)));
    expect(p.json.whatsapp.state).toBe("pending");
    await e.say(digits, `CLAIM ${p.json.whatsapp.confirm.code}`, { venueLine: true });
    expect(e.lastTo(digits)?.text).toContain(LINE);
    expect(await optins(v.placeId)).toHaveLength(0);
    expect(await consents(digits)).toHaveLength(0);
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(false);
  });

  it("a claim from before the switch still finishes, with booking requests left off and the line said", async () => {
    const v = await venueWithNumber(e);
    const m = await signIn(e);
    const c = await whenFinal(() => api(m, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: true }));
    for (let i = 0; i < 2; i++) {
      // The same code twice gives the same answer.
      await e.say(v.digits, `CLAIM ${c.json.whatsappCode.code}`, { venueLine: true });
      expect(e.lastTo(v.digits)?.text).toContain("is confirmed");
      expect(e.lastTo(v.digits)?.text).toContain(LINE);
      expect(e.lastTo(v.digits)?.text).not.toContain("will send booking requests");
    }
    expect((await api(m, "GET", "/me/venue-claims")).json.claims[0]).toMatchObject({ id: c.json.claim.id, status: "verified" });
    expect(await optins(v.placeId)).toHaveLength(0);
    expect(await consents(v.digits)).toHaveLength(0);
  });

  it("a new code for a claim from before names no terms and holds no yes, and still finishes the claim with the line said", async () => {
    const v = await venueWithNumber(e);
    const m = await signIn(e);
    const c = await whenFinal(() => api(m, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: true }));

    const again = await api(m, "POST", `/venue-claims/${c.json.claim.id}/code`);
    expect(again.status).toBe(200);
    const codes = await e.admin.sql<{ termsVersion: string; bookingOptin: boolean }[]>`
      select terms_version, booking_optin from public.whatsapp_claim_codes where claim_id = ${c.json.claim.id}`;
    expect(codes).toEqual([{ termsVersion: "none", bookingOptin: false }]);

    await e.say(v.digits, `CLAIM ${again.json.whatsappCode.code}`, { venueLine: true });
    expect(e.lastTo(v.digits)?.text).toContain("is confirmed");
    expect(e.lastTo(v.digits)?.text).toContain(LINE);
    expect((await api(m, "GET", "/me/venue-claims")).json.claims[0]).toMatchObject({ id: c.json.claim.id, status: "verified" });
    expect(await optins(v.placeId)).toHaveLength(0);
    expect(await consents(v.digits)).toHaveLength(0);
  });

  it("requests already on stay on, and can still be turned off", async () => {
    const v = await claimedBefore(true);
    expect((await api(v.owner, "GET", `/venues/${v.placeId}/whatsapp`)).json.whatsapp.state).toBe("on");
    expect((await api(v.owner, "DELETE", `/venues/${v.placeId}/whatsapp`)).json.whatsapp.state).toBe("off");
  });
});

describe("turning booking requests on once the terms are final", () => {
  afterEach(() => void (VENUE_TERMS.final = false));

  it("stores the version only from a yes to these terms", async () => {
    const v = await claimedBefore();
    VENUE_TERMS.final = true;
    for (const body of [yes(v.digits, { termsAccepted: undefined }), yes(v.digits, { termsVersion: "VT-0" })]) {
      expect((await api(v.owner, "PUT", `/venues/${v.placeId}/whatsapp`, body)).status).toBe(409);
    }
    expect((await api(v.owner, "PUT", `/venues/${v.placeId}/whatsapp`, yes(v.digits, { termsAccepted: false }))).status).toBe(400);
    expect(await optins(v.placeId)).toHaveLength(0);
    expect(await optinCodes(v.placeId)).toHaveLength(0);

    const on = await api(v.owner, "PUT", `/venues/${v.placeId}/whatsapp`, yes(v.digits));
    expect(on.json.whatsapp.state).toBe("on");
    expect((await optins(v.placeId))[0]!.evidenceRef).toBe(`venue_claims:${v.claimId}:terms:${VENUE_TERMS_VERSION}`);
  });

  it("a code that names an older version turns nothing on and stores nothing", async () => {
    const v = await claimedBefore();
    VENUE_TERMS.final = true;
    const digits = waNumber();
    const p = await api(v.owner, "PUT", `/venues/${v.placeId}/whatsapp`, yes(digits));
    await e.admin.sql`update public.whatsapp_claim_codes set terms_version = 'VT-0' where place_id = ${v.placeId} and purpose = 'optin'`;
    await e.say(digits, `CLAIM ${p.json.whatsapp.confirm.code}`, { venueLine: true });
    expect(e.lastTo(digits)?.text).toContain("didn't work");
    expect(await optins(v.placeId)).toHaveLength(0);
  });
});
