/**
 * B22 routes for the venue page (B20), the app and the staff tools: venue claims, the venue's
 * WhatsApp booking opt-in, a person's WhatsApp updates, templates and status.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { whatsappRoutes } from "../contract";
import { api, caller, signIn, venueWithNumber, waEnv, waNumber, type WaEnv } from "./wa-helpers";
import { VENUE_TERMS, VENUE_TERMS_VERSION } from "@tonightly/contracts";

// The claim flows as they run once the venue terms are final (venue-terms.test.ts holds them closed).
VENUE_TERMS.final = true;

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv({ WA_REQUIRE_APPROVED_TEMPLATES: "1" });
});
afterAll(async () => {
  await e.close();
});

async function staff(role: "ops" | "founder" | "curator") {
  const s = await signIn(e);
  await e.admin.sql`insert into public.staff_roles (user_id, role) values (${s.userId}, ${role}) on conflict do nothing`;
  return s;
}

/** A venue claimed and verified by code, with the manager signed in. */
async function claimedVenue(bookings = false) {
  const v = await venueWithNumber(e);
  const manager = await signIn(e);
  const c = await api(manager, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: bookings });
  expect(c.status).toBe(201);
  await e.say(v.digits, `CLAIM ${c.json.whatsappCode.code}`, { venueLine: true });
  return { ...v, manager, claimId: c.json.claim.id as string };
}

describe("venue claims", () => {
  it("by code: only the listed number verifies; a wrong number counts and five kill the code", async () => {
    const v = await venueWithNumber(e);
    const m = await signIn(e);
    const c = await api(m, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION });
    const code = c.json.whatsappCode.code as string;
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    for (let i = 0; i < 5; i++) await e.say(waNumber(), `CLAIM ${code}`, { venueLine: true });
    await e.say(v.digits, `CLAIM ${code}`, { venueLine: true });
    expect(e.lastTo(v.digits)?.text).toContain("didn't work");
    const [row] = await e.admin.sql<{ status: string }[]>`select status from public.venue_claims where id = ${c.json.claim.id}`;
    expect(row!.status).toBe("pending");
    // A new code works from the listed number.
    const again = await api(m, "POST", `/venue-claims/${c.json.claim.id}/code`);
    expect(again.status).toBe(200);
    await e.say(v.digits, `CLAIM ${again.json.whatsappCode.code}`, { venueLine: true });
    const mine = await api(m, "GET", "/me/venue-claims");
    expect(mine.json.claims[0]).toMatchObject({ id: c.json.claim.id, status: "verified" });
    const [place] = await e.admin.sql<{ claimedBy: string }[]>`select claimed_by from public.places where id = ${v.placeId}`;
    expect(place!.claimedBy).toBe(m.userId);
  });

  it("refuses a code claim for a venue with no number, a second claim, guests, and WhatsApp bookings without the code method", async () => {
    const v = await venueWithNumber(e);
    await e.admin.sql`update public.places set whatsapp = null, phone = null where id = ${v.placeId}`;
    const m = await signIn(e);
    expect((await api(m, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION })).status).toBe(409);
    expect((await api(m, "POST", "/venue-claims", { placeId: v.placeId, method: "site_link", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: true, siteLink: "https://example.com/tonightly" })).status).toBe(400);
    const ok = await api(m, "POST", "/venue-claims", { placeId: v.placeId, method: "site_link", role: "owner", termsVersion: VENUE_TERMS_VERSION, siteLink: "https://example.com/tonightly" });
    expect(ok.status).toBe(201);
    expect(ok.json.whatsappCode).toBeNull();
    expect((await api(m, "POST", "/venue-claims", { placeId: v.placeId, method: "site_link", role: "owner", termsVersion: VENUE_TERMS_VERSION, siteLink: "https://example.com/x" })).status).toBe(409);
    const guest = await signIn(e, { guest: "Visitor" });
    expect((await api(guest, "POST", "/venue-claims", { placeId: v.placeId, method: "site_link", role: "owner", termsVersion: VENUE_TERMS_VERSION, siteLink: "https://example.com/x" })).status).toBe(403);
  });

  it("by site link or documents: staff verify or reject; others cannot", async () => {
    const v = await venueWithNumber(e);
    const m = await signIn(e);
    const c = await api(m, "POST", "/venue-claims", { placeId: v.placeId, method: "documents", role: "manager", termsVersion: VENUE_TERMS_VERSION, documentPaths: [`${(await Promise.resolve(m)).userId}/licence.pdf`] });
    expect((await api(m, "POST", `/staff/venue-claims/${c.json.claim.id}/decision`, { decision: "verify" })).status).toBe(403);
    const curator = await staff("curator");
    const list = await api(curator, "GET", "/staff/venue-claims?status=pending");
    expect(list.json.claims.find((x: { id: string }) => x.id === c.json.claim.id)).toMatchObject({ documentPaths: [`${(await Promise.resolve(m)).userId}/licence.pdf`] });
    const d = await api(curator, "POST", `/staff/venue-claims/${c.json.claim.id}/decision`, { decision: "verify" });
    expect(d.json.claim.status).toBe("verified");
    const [s] = await e.admin.sql<{ role: string }[]>`select role from public.venue_staff where place_id = ${v.placeId} and user_id = ${m.userId}`;
    expect(s!.role).toBe("manager");
    expect((await api(curator, "POST", `/staff/venue-claims/${c.json.claim.id}/decision`, { decision: "reject" })).status).toBe(409);
    const [log] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.audit_log where action = 'venue_claim.verified' and target_id = ${c.json.claim.id}`;
    expect(log!.n).toBe(1);
  });

  it("a pending claim can be withdrawn by its claimant only", async () => {
    const v = await venueWithNumber(e);
    const m = await signIn(e);
    const other = await signIn(e);
    const c = await api(m, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION });
    expect((await api(other, "DELETE", `/venue-claims/${c.json.claim.id}`)).status).toBe(404);
    expect((await api(m, "DELETE", `/venue-claims/${c.json.claim.id}`)).status).toBe(200);
    await e.say(v.digits, `CLAIM ${c.json.whatsappCode.code}`, { venueLine: true });
    expect(e.lastTo(v.digits)?.text).toContain("didn't work");
  });
});

describe("the venue's WhatsApp booking opt-in", () => {
  it("a number the venue proved by its claim switches on at once; off closes it; only venue staff can change it", async () => {
    const v = await claimedVenue();
    const stranger = await signIn(e);
    expect((await api(stranger, "PUT", `/venues/${v.placeId}/whatsapp`, { whatsappNumber: `+${v.digits}`, termsVersion: VENUE_TERMS_VERSION, termsAccepted: true, agree: true })).status).toBe(403);
    const on = await api(v.manager, "PUT", `/venues/${v.placeId}/whatsapp`, { whatsappNumber: `+${v.digits}`, termsVersion: VENUE_TERMS_VERSION, termsAccepted: true, agree: true });
    expect(on.json.whatsapp).toMatchObject({ state: "on", how: "claim_flow", numberEndsWith: v.digits.slice(-4) });
    await e.drain();
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(true);
    const off = await api(v.manager, "DELETE", `/venues/${v.placeId}/whatsapp`);
    expect(off.json.whatsapp.state).toBe("off");
    await e.drain();
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(false);
  });

  it("a new number is pending until the venue sends the code from it", async () => {
    const v = await claimedVenue();
    const bookingNumber = waNumber();
    const p = await api(v.manager, "PUT", `/venues/${v.placeId}/whatsapp`, { whatsappNumber: `+${bookingNumber}`, termsVersion: VENUE_TERMS_VERSION, termsAccepted: true, agree: true });
    expect(p.json.whatsapp).toMatchObject({ state: "pending", numberEndsWith: bookingNumber.slice(-4) });
    expect((await api(v.manager, "GET", `/venues/${v.placeId}/whatsapp`)).json.whatsapp.state).toBe("pending");
    await e.say(bookingNumber, `CLAIM ${p.json.whatsapp.confirm.code}`, { venueLine: true });
    expect(e.lastTo(bookingNumber)?.text).toContain("will now send booking requests");
    const g = await api(v.manager, "GET", `/venues/${v.placeId}/whatsapp`);
    expect(g.json.whatsapp).toMatchObject({ state: "on", numberEndsWith: bookingNumber.slice(-4) });
  });

  it("a venue that sent STOP: staff cannot opt it back in; the venue page asks for the code from the number", async () => {
    const v = await claimedVenue(true);
    await e.say(v.digits, "STOP", { venueLine: true });
    const ops = await staff("ops");
    const r = await api(ops, "POST", `/staff/venues/${v.placeId}/whatsapp`, { whatsappNumber: `+${v.digits}`, how: "recorded_call", evidenceRef: "call-note-17" });
    expect(r.status).toBe(409);
    expect((await api(v.manager, "GET", `/venues/${v.placeId}/whatsapp`)).json.whatsapp.state).toBe("stopped");
    const p = await api(v.manager, "PUT", `/venues/${v.placeId}/whatsapp`, { whatsappNumber: `+${v.digits}`, termsVersion: VENUE_TERMS_VERSION, termsAccepted: true, agree: true });
    expect(p.json.whatsapp.state).toBe("pending");
  });

  it("staff record a yes given by phone, and pause and resume a venue; every change is logged", async () => {
    const v = await venueWithNumber(e);
    const ops = await staff("ops");
    const r = await api(ops, "POST", `/staff/venues/${v.placeId}/whatsapp`, { whatsappNumber: `+${v.digits}`, how: "recorded_call", evidenceRef: "call-note-18" });
    expect(r.status).toBe(200);
    await e.drain();
    expect(e.rt.gateway!.ctx.venues.get(v.placeId)).toMatchObject({ method: "phone_call", optedIn: true });
    await api(ops, "POST", `/staff/venues/${v.placeId}/whatsapp/pause`, { paused: true });
    await e.drain();
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(false);
    await api(ops, "POST", `/staff/venues/${v.placeId}/whatsapp/pause`, { paused: false });
    await e.drain();
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(true);
    const [n] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.audit_log where target_id = ${v.placeId} and action like 'venue_whatsapp.%'`;
    expect(n!.n).toBe(3);
    const curator = await staff("curator");
    expect((await api(curator, "POST", `/staff/venues/${v.placeId}/whatsapp/pause`, { paused: true })).status).toBe(403);
  });
});

describe("a person's WhatsApp updates", () => {
  it("on: consent rows and the number linked; off: withdrawn and unlinked", async () => {
    const m = await signIn(e);
    const on = await api(m, "PUT", "/me/whatsapp", { planUpdates: true, marketing: false, noticeVersion: "app-wa-v1" });
    expect(on.json.whatsapp).toMatchObject({ planUpdates: true, marketing: false });
    expect(on.json.whatsapp.chatLink).toBe(`https://wa.me/${e.wa.gateway.displayNumber}`);
    await e.drain();
    const h = e.rt.gateway!.ctx.contacts.resolve(m.userId);
    expect(h).toBeTruthy();
    expect(e.rt.gateway!.ctx.consent.has(h!, "wa_plan_updates")).toBe(true);
    const [link] = await e.admin.sql<{ userId: string }[]>`select user_id from public.whatsapp_contacts where phone_hash = ${h!}`;
    expect(link!.userId).toBe(m.userId);
    const off = await api(m, "DELETE", "/me/whatsapp");
    expect(off.json.whatsapp.planUpdates).toBe(false);
    await e.drain();
    expect(e.rt.gateway!.ctx.consent.has(h!, "wa_plan_updates")).toBe(false);
    expect(e.rt.gateway!.ctx.contacts.resolve(m.userId)).toBeUndefined();
  });

  it("a web guest can read and stop, but turning it on needs the app", async () => {
    const g = await signIn(e, { guest: "Wambui" });
    expect((await api(g, "GET", "/me/whatsapp")).status).toBe(200);
    expect((await api(g, "PUT", "/me/whatsapp", { planUpdates: true, noticeVersion: "v1" })).status).toBe(403);
    expect((await api(g, "DELETE", "/me/whatsapp")).status).toBe(200);
    expect((await api(caller(e), "GET", "/me/whatsapp")).status).toBe(401);
  });
});

describe("templates and status (staff)", () => {
  it("every template is listed as a draft with its Meta body; only the founder marks them; only approved ones go out", async () => {
    await e.admin.sql`update public.message_templates set meta_status = 'draft'`;
    e.rt.templatesChanged();
    const ops = await staff("ops");
    const founder = await staff("founder");
    const list = await api(ops, "GET", "/staff/whatsapp/templates");
    expect(list.json.templates.length).toBe(13);
    expect(list.json.templates.every((t: { status: string }) => t.status === "draft")).toBe(true);
    expect(list.json.templates.find((t: { name: string }) => t.name === "its_on")).toMatchObject({ category: "utility", submission: { name: "its_on", category: "UTILITY" } });
    expect((await api(ops, "PUT", "/staff/whatsapp/templates/its_on", { status: "approved" })).status).toBe(403);
    expect((await api(founder, "PUT", "/staff/whatsapp/templates/no_such_template", { status: "approved" })).status).toBe(404);

    // With WA_REQUIRE_APPROVED_TEMPLATES on, the plan invite (a template) is refused until approved.
    const m = await signIn(e);
    await api(m, "PUT", "/me/whatsapp", { planUpdates: true, noticeVersion: "app-wa-v1" });
    const { plan } = await m.client.call("createPlan", { body: { occasion: "drinks", planDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), proposedWindow: { start: new Date(Date.now() + 86_400_000).toISOString(), end: new Date(Date.now() + 90_000_000).toISOString() } } });
    await e.deps.db.service(null, async (tx) => {
      const { enqueueWhatsapp } = await import("../jobs");
      await enqueueWhatsapp(tx, { name: "plan_invite", planId: plan.id, userId: m.userId });
    });
    const r1 = await e.drain();
    expect(JSON.stringify(r1)).toContain("done");
    const [job1] = await e.admin.sql<{ result: { result: Array<{ ok: boolean; reason?: string }> } }[]>`
      select result from public.jobs where kind = 'whatsapp.command' and payload ->> 'name' = 'plan_invite' and payload ->> 'planId' = ${plan.id}`;
    expect(job1!.result.result[0]).toEqual({ memberRef: m.userId, ok: false, reason: "not_approved" });

    const set = await api(founder, "PUT", "/staff/whatsapp/templates/plan_invite", { status: "approved" });
    expect(set.json.status).toBe("approved");
    e.rt.templatesChanged();
    await e.deps.db.service(null, async (tx) => {
      const { enqueue } = await import("../../../worker/queue");
      await enqueue(tx, "whatsapp.command", { name: "plan_invite", planId: plan.id, userId: m.userId });
    });
    await e.drain();
    const jobs = await e.admin.sql<{ result: { result: Array<{ ok: boolean; reason?: string }> } }[]>`
      select result from public.jobs where kind = 'whatsapp.command' and payload ->> 'name' = 'plan_invite' and payload ->> 'planId' = ${plan.id} order by id`;
    expect(jobs.at(-1)!.result.result[0]).toEqual({ memberRef: m.userId, ok: true });
    // That invite was a paid template (the person never wrote to us): its cost is in budget_days.
    const [cost] = await e.admin.sql<{ cost: number; day: string }[]>`
      select cost_micro_usd as cost, to_char(charge_day, 'YYYY-MM-DD') as day from public.whatsapp_messages
       where template_name = 'plan_invite' and charge_day is not null order by created_at desc limit 1`;
    const [day] = await e.admin.sql<{ spend: number }[]>`select spend_micro_usd as spend from public.budget_days where service = 'whatsapp' and day = ${cost!.day}::date`;
    expect(cost!.cost).toBeGreaterThan(0);
    expect(day!.spend).toBeGreaterThanOrEqual(cost!.cost);

    const status = await api(ops, "GET", "/staff/whatsapp/status");
    expect(status.json).toMatchObject({ enabled: true, templatesApproved: 1, templatesTotal: 13, numbers: { venue: "…0099" } });
    expect(typeof status.json.inboxFailed).toBe("number");
    expect(status.json.lease.holder).toMatch(/^wa-/);
  });

  it("every route in the contract is mounted, and all but the public one refuse a caller with no sign-in", async () => {
    const anon = caller(e);
    for (const [name, def] of Object.entries(whatsappRoutes)) {
      const path = def.path.replace(/:[a-zA-Z]+/g, "00000000-0000-4000-8000-000000000000");
      const r = await anon.raw(def.method, path, "body" in def ? {} : undefined);
      expect(r.status, name).toBe(def.access === "public" ? 200 : 401);
    }
  });
});
