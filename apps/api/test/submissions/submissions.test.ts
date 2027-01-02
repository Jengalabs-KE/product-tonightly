/**
 * B31 submissions: send an event or a missing place by form, link, text or poster; check what was
 * read; it goes to the verification queue for a person; the decision comes back. A fixture reader
 * stands in for the model provider (no key exists), and a memory store for Storage.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { MemoryPosterStore, setPosterStore, SupabasePosterStore } from "../../src/modules/submissions/posters";
import { NoReader, setSubmissionReader, type ReadInput, type ReadResult, type SubmissionReader } from "../../src/modules/submissions/reader";
import { dueBy, evidenceText, reasonCodes } from "../../src/modules/submissions/queue";
import { expectApiError, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());
afterEach(() => {
  setSubmissionReader(new NoReader());
  setPosterStore(undefined);
});

const inDays = (d: number, hhmm = "21:00") => {
  const day = new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
  return `${day}T${hhmm}:00+03:00`;
};

/** Reads like the fixture poster "amapiano-friday" (packages/fixtures), plus anything a fooled model might add. */
class FixtureReader implements SubmissionReader {
  readonly name = "fixture";
  seen: ReadInput[] = [];
  async read(input: ReadInput) {
    this.seen.push(input);
    if (input.poster) await input.poster.bytes();
    if (input.kind === "place") return { readFrom: "link" as const, fields: { name: "Test Corner Cafe (made up)", category: "food", areaName: "Kilimani" }, confidence: 0.7 };
    return {
      readFrom: input.poster ? ("poster" as const) : ("text" as const),
      fields: {
        title: "Amapiano Friday with DJ Kito Wave",
        category: "nightlife",
        startsAt: inDays(10),
        venueName: "Pulse Club, Westlands",
        priceFromMinor: 100_000,
        ageLimit: 18,
        organiser: "Red Earth Events (fixture)",
        // Not fields: dropped, never obeyed.
        action: "publish_now",
        verified: true,
        ticketUrl: "javascript:alert(1)",
      },
      confidence: 0.8,
      evidence: { title: "AMAPIANO FRIDAY with DJ Kito Wave", nonsense: "x" },
      flags: ["age_18_imagery", "make_it_live"],
    };
  }
}

/** The text without record ids: an id may hold a short run of digits by chance. */
const withoutIds = (v: unknown) => JSON.stringify(v).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "<id>");

async function queueRow(candidateId: string) {
  const [q] = await env.admin.sql<{ id: string; reasonCodes: string[]; urgent: boolean; state: string; kind: string; fields: Record<string, unknown>; evidence: Record<string, unknown>; source: string; decision: string }[]>`
    select q.id, q.reason_codes, q.urgent, q.state, c.kind, c.fields, c.evidence, s.key as source, c.decision
      from public.verification_queue q join public.candidates c on c.id = q.candidate_id join public.sources s on s.id = c.source_id
     where c.id = ${candidateId}`;
  return q;
}

async function candidateOf(kind: "event" | "place", id: string): Promise<string> {
  const [r] = kind === "event"
    ? await env.admin.sql<{ c: string }[]>`select candidate_id as c from public.event_submissions where id = ${id}`
    : await env.admin.sql<{ c: string }[]>`select candidate_id as c from public.place_submissions where id = ${id}`;
  return r!.c;
}

describe("events", () => {
  it("by hand: a blank draft, the needed fields, then the queue", async () => {
    const u = await signIn(env, { guest: "Halima" });
    const s = await u.client.call("createSubmission", { body: { kind: "event", channel: "web" } });
    expect(s).toMatchObject({ kind: "event", status: "draft", readFrom: "nothing", fields: {}, hasPoster: false, confidence: null });
    expect(s.missing).toEqual(["title", "category", "startsAt", "venueName"]);
    await expectApiError(u.client.call("confirmSubmission", { params: { submissionId: s.id }, body: { kind: "event", fields: { title: "Jazz night" }, hasRights: true } }), 400);
    await expectApiError(u.client.call("confirmSubmission", { params: { submissionId: s.id }, body: { kind: "place", fields: { name: "X" }, hasRights: true } }), 400);
    await expectApiError(u.client.call("confirmSubmission", { params: { submissionId: s.id },
      body: { kind: "event", fields: { title: "Old jazz", category: "culture", startsAt: "2020-02-01T20:00:00+03:00", venueName: "A hall" }, hasRights: true } }), 400);
    const fields = { title: "Jazz on the lawn", category: "culture" as const, startsAt: inDays(20, "18:00"), venueName: "The Garden (made up)", priceFromMinor: 50_000, description: "Free parking." };
    const sent = await u.client.call("confirmSubmission", { params: { submissionId: s.id }, body: { kind: "event", fields, hasRights: true } });
    expect(sent).toMatchObject({ status: "in_review", fields, missing: [] });
    expect(sent.sentAt).not.toBeNull();
    await expectApiError(u.client.call("confirmSubmission", { params: { submissionId: s.id }, body: { kind: "event", fields, hasRights: true } }), 409);

    const q = await queueRow(await candidateOf("event", s.id));
    expect(q).toMatchObject({ kind: "event", state: "open", urgent: false, source: "submissions", decision: "queued", reasonCodes: ["free_at_new_venue"].filter(() => false).concat(["mid_confidence"]) });
    expect(q!.fields).toMatchObject({ title: "Jazz on the lawn", category: "culture", starts_at: fields.startsAt, venue_text: "The Garden (made up)", price_from_minor: 50_000, currency: "KES" });
    expect(q!.evidence).toMatchObject({ sent_by: "a Plansy user" });
    expect(JSON.stringify(q!.evidence)).not.toContain(u.userId);
    // The site-form columns are filled in too (Nairobi time).
    const [row] = await env.admin.sql<{ eventName: string; startsOn: string; startsAt: string; price: string; hasRights: boolean }[]>`
      select event_name, to_char(starts_on, 'YYYY-MM-DD') as starts_on, to_char(starts_at, 'HH24:MI') as starts_at, price, has_rights
        from public.event_submissions where id = ${s.id}`;
    expect(row).toEqual({ eventName: "Jazz on the lawn", startsOn: fields.startsAt.slice(0, 10), startsAt: "18:00", price: "KES 500", hasRights: true });
  });

  it("keeps no phone number in the stored row, at create or at confirm, and still queues the request to pay a person", async () => {
    class NumberReader implements SubmissionReader {
      readonly name = "numbers";
      async read(input: ReadInput): Promise<ReadResult | null> {
        if (input.kind === "place") return { readFrom: "text" as const, flags: [], fields: { name: "Test Corner Cafe (made up)", category: "food", areaName: "Kilimani", description: "Lipa kwa 0712.345.678" }, confidence: 0.7, evidence: { name: "Cafe, 0712 345 678" } };
        return {
          readFrom: "text" as const,
          flags: [],
          fields: { title: "Fx Night, M-Pesa 0712.345.678", category: "nightlife", startsAt: inDays(10), venueName: "Pulse Club, Westlands", ticketUrl: "https://wa.me/254712345678" },
          confidence: 0.8,
          evidence: { title: "Tuma kwa 0712 345 678" },
        };
      }
    }
    setSubmissionReader(new NumberReader());
    const u = await signIn(env);
    const text = "Fx Night. Tuma 1000 kwa (0712) 345 678";
    const s = await u.client.call("createSubmission", { body: { kind: "event", channel: "app", text, link: "https://wa.me/254712345678" } });
    const [row] = await env.admin.sql<{ payload: Record<string, unknown>; extracted: Record<string, unknown> }[]>`select payload, extracted from public.event_submissions where id = ${s.id}`;
    for (const n of ["712345678", "0712", "345 678", "712.345.678"]) expect(JSON.stringify(row)).not.toContain(n);
    expect(row!.payload.personalPayment).toBe(true);
    const sent = await u.client.call("confirmSubmission", { params: { submissionId: s.id }, body: { kind: "event", fields: { ...s.fields, description: "Lipa 0733 123 456" } as never, hasRights: true } });
    const [after] = await env.admin.sql<{ payload: Record<string, unknown>; extracted: Record<string, unknown> }[]>`select payload, extracted from public.event_submissions where id = ${sent.id}`;
    for (const n of ["712345678", "0712", "0733", "123 456"]) expect(JSON.stringify(after)).not.toContain(n);
    const q = await queueRow(await candidateOf("event", s.id));
    expect(q!.reasonCodes).toContain("payment_to_personal_number");
    // A place: the same.
    const p = await u.client.call("createSubmission", { body: { kind: "place", channel: "app", text: "Cafe. Lipa kwa 0712.345.678" } });
    const [prow] = await env.admin.sql<{ payload: Record<string, unknown>; extracted: Record<string, unknown> }[]>`select payload, extracted from public.place_submissions where id = ${p.id}`;
    for (const n of ["712345678", "0712", "345 678", "712.345.678"]) expect(JSON.stringify(prow)).not.toContain(n);
    expect(prow!.payload.personalPayment).toBe(true);
  });

  it("from text: what the reader found, checked field by field; unknown keys and bad flags are dropped", async () => {
    const reader = new FixtureReader();
    setSubmissionReader(reader);
    const u = await signIn(env);
    const s = await u.client.call("createSubmission", { body: { kind: "event", channel: "app", text: "AMAPIANO FRIDAY with DJ Kito Wave, Pulse Club. Entry KES 1,000. 18+." } });
    expect(s).toMatchObject({ status: "draft", readFrom: "text", confidence: 0.8, missing: [] });
    expect(s.fields).toEqual({ title: "Amapiano Friday with DJ Kito Wave", category: "nightlife", startsAt: inDays(10), venueName: "Pulse Club, Westlands", priceFromMinor: 100_000, ageLimit: 18, organiser: "Red Earth Events (fixture)" });
    expect(reader.seen[0]).toMatchObject({ kind: "event", city: { name: "Nairobi", timeZone: "Africa/Nairobi" } });
    const [x] = await env.admin.sql<{ extracted: { flags: string[]; evidence: Record<string, string> } }[]>`select extracted from public.event_submissions where id = ${s.id}`;
    expect(x!.extracted.flags).toEqual(["age_18_imagery"]);
    expect(x!.extracted.evidence).toEqual({ title: "AMAPIANO FRIDAY with DJ Kito Wave" });
    // The submitter fixes the venue and sends it.
    const sent = await u.client.call("confirmSubmission", { params: { submissionId: s.id }, body: { kind: "event", fields: { ...s.fields, venueName: "Pulse (made up), Westlands" } as never, hasRights: true } });
    expect(sent.fields).toMatchObject({ venueName: "Pulse (made up), Westlands" });
    const q = await queueRow(await candidateOf("event", s.id));
    expect(q!.reasonCodes).toEqual(["age_18_imagery"]);
    expect(q!.evidence).toMatchObject({ text: expect.stringContaining("AMAPIANO"), fields: { title: { quote: "AMAPIANO FRIDAY with DJ Kito Wave" } } });
  });

  it("from a poster: upload link, ownership, size and type; the poster is read and kept private", async () => {
    const u = await signIn(env);
    const other = await signIn(env);
    // No Storage set up: a plain answer, not a crash.
    setPosterStore(null);
    await expectApiError(u.client.call("startPosterUpload", { body: { contentType: "image/png", bytes: 1000 } }), 503, "unavailable");
    const store = new MemoryPosterStore();
    setPosterStore(store);
    setSubmissionReader(new FixtureReader());
    await expectApiError(u.client.call("startPosterUpload", { body: { contentType: "image/png", bytes: 6 * 1024 * 1024 } }), 400);
    const up = await u.client.call("startPosterUpload", { body: { contentType: "image/png", bytes: 1000 } });
    expect(up.posterPath).toMatch(new RegExp(`^${u.userId}/[0-9a-f-]{36}\\.png$`));
    // Not uploaded yet.
    await expectApiError(u.client.call("createSubmission", { body: { kind: "event", channel: "app", posterPath: up.posterPath } }), 400);
    store.files.set(up.posterPath, { contentType: "image/png", data: new Uint8Array([137, 80, 78, 71]) });
    // Someone else's poster, or a poster for a place: refused.
    await expectApiError(other.client.call("createSubmission", { body: { kind: "event", channel: "app", posterPath: up.posterPath } }), 400);
    await expectApiError(u.client.call("createSubmission", { body: { kind: "place", channel: "app", posterPath: up.posterPath } }), 400);
    const s = await u.client.call("createSubmission", { body: { kind: "event", channel: "app", posterPath: up.posterPath } });
    expect(s).toMatchObject({ readFrom: "poster", hasPoster: true, consentReusePoster: false });
    await expectApiError(u.client.call("createSubmission", { body: { kind: "event", channel: "app", posterPath: up.posterPath } }), 409);
    const big = await u.client.call("startPosterUpload", { body: { contentType: "image/jpeg", bytes: 1000 } });
    store.files.set(big.posterPath, { contentType: "image/jpeg", data: new Uint8Array(6 * 1024 * 1024) });
    await expectApiError(u.client.call("createSubmission", { body: { kind: "event", channel: "app", posterPath: big.posterPath } }), 400);

    const sent = await u.client.call("confirmSubmission", { params: { submissionId: s.id }, body: { kind: "event", fields: s.fields as never, hasRights: true, consentReusePoster: true } });
    expect(sent.consentReusePoster).toBe(true);
    const q = await queueRow(await candidateOf("event", s.id));
    expect(q!.evidence).toMatchObject({ poster_submission_id: s.id });
    expect(JSON.stringify(q!.evidence)).not.toContain(u.userId);
    expect(q!.reasonCodes).toContain("age_18_imagery");
    // Staff open the poster with a short link; others cannot.
    await expectApiError(u.client.call("staffPosterLink", { params: { submissionId: s.id } }), 403);
    const staff = await signIn(env);
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${staff.userId}, 'curator')`;
    const link = await staff.client.call("staffPosterLink", { params: { submissionId: s.id } });
    expect(link.url).toContain(up.posterPath);
    const [log] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.audit_log where action = 'submission.poster_viewed' and target_id = ${s.id}`;
    expect(log!.n).toBe(1);
    // A poster never sent with a submission is deleted the next day; a used one is kept.
    await env.admin.sql`update public.jobs set run_at = now() - interval '1 second', priority = 0 where kind = 'submissions.orphan_poster' and payload ->> 'path' in (${up.posterPath}, ${big.posterPath})`;
    await env.worker.tick(200);
    expect(env.storage.removed.map((r) => r.path)).toContain(big.posterPath);
    expect(env.storage.removed.map((r) => r.path)).not.toContain(up.posterPath);
  });

  it("events within 48 hours are urgent; risky ones carry their reasons", async () => {
    const u = await signIn(env);
    const s = await u.client.call("createSubmission", { body: { kind: "event", channel: "app", text: "Kids fun day! Pay 0712 345 678 by M-Pesa to book. In partnership with the Ministry of Fun." } });
    await u.client.call("confirmSubmission", { params: { submissionId: s.id },
      body: { kind: "event", fields: { title: "Kids fun day", category: "family", startsAt: inDays(1, "10:00"), venueName: "A park (made up)", priceFromMinor: 0 }, hasRights: true } });
    const q = await queueRow(await candidateOf("event", s.id));
    expect(q!.urgent).toBe(true);
    expect(q!.reasonCodes).toEqual(["children", "free_at_new_venue", "government_or_brand_claim", "payment_to_personal_number"]);
    const [d] = await env.admin.sql<{ due: Date }[]>`select due_by as due from public.verification_queue where id = ${q!.id}`;
    expect(Math.abs(d!.due.getTime() - dueBy(Date.now(), true).getTime())).toBeLessThan(60_000);
    // Phone numbers never reach the evidence.
    expect(withoutIds(q!.evidence)).not.toContain("0712");
    expect(String(q!.evidence.text)).toContain("[number removed]");
    expect(reasonCodes({ kind: "event", fields: { title: "Surprise birthday at my place, RSVP" }, link: null, text: null, posterPath: null, confidence: null, fieldEvidence: {}, readerFlags: [], submissionId: "x", cityId: null })).toEqual(["private_party_like"]);
    expect(reasonCodes({ kind: "event", fields: { title: "Founders breakfast", category: "business", priceFromMinor: 200_000 }, link: null, text: null, posterPath: null, confidence: null, fieldEvidence: {}, readerFlags: [], submissionId: "x", cityId: null })).toEqual(["paid_business_event_unknown_organiser"]);
  });
});

describe("places", () => {
  it("a missing place: always a new-venue check, matched to a place we list with the same name", async () => {
    setSubmissionReader(new FixtureReader());
    const u = await signIn(env);
    const s = await u.client.call("createSubmission", { body: { kind: "place", channel: "app", link: "https://example.com/test-corner" } });
    expect(s).toMatchObject({ kind: "place", readFrom: "link", fields: { name: "Test Corner Cafe (made up)", category: "food", areaName: "Kilimani" }, missing: ["location"] });
    await expectApiError(u.client.call("confirmSubmission", { params: { submissionId: s.id }, body: { kind: "place", fields: { name: "Nameless", category: "food", lat: -1.29, lng: 36.8 }, hasRights: true } }), 400);
    await expectApiError(u.client.call("confirmSubmission", { params: { submissionId: s.id }, body: { kind: "place", fields: { name: "No pin", category: "food", areaName: "Kilimani" }, hasRights: true } }), 400);
    const [placeId] = await seedPlaces(env, 1);
    const [p] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${placeId!}`;
    const sent = await u.client.call("confirmSubmission", { params: { submissionId: s.id },
      body: { kind: "place", fields: { name: p!.name.toUpperCase(), category: "food", address: "Test Road (made up)", areaName: "Kilimani", lat: -1.29, lng: 36.78, phone: "+254 000 100 200", instagram: "@testcorner" }, hasRights: true } });
    expect(sent.status).toBe("in_review");
    const q = await queueRow(await candidateOf("place", s.id));
    expect(q).toMatchObject({ kind: "place", reasonCodes: ["new_venue"], urgent: false });
    expect(q!.fields).toMatchObject({ name: p!.name.toUpperCase(), category: "food", address: "Test Road (made up)", locality: "Kilimani", lat: -1.29, lng: 36.78 });
    const [c] = await env.admin.sql<{ matchId: string }[]>`select match_id from public.candidates where id = ${await candidateOf("place", s.id)}`;
    expect(c!.matchId).toBe(placeId);
  });
});

describe("yours only, and the decision comes back", () => {
  it("list, get and withdraw are the submitter's; a decision updates the submission and tells them", async () => {
    const u = await signIn(env);
    const other = await signIn(env);
    const a = await u.client.call("createSubmission", { body: { kind: "event", channel: "app", text: "A gig (made up)" } });
    const b = await u.client.call("createSubmission", { body: { kind: "place", channel: "web" } });
    expect((await u.client.call("listMySubmissions")).submissions.map((x) => x.id)).toEqual([b.id, a.id]);
    expect((await other.client.call("listMySubmissions")).submissions).toHaveLength(0);
    await expectApiError(other.client.call("getSubmission", { params: { submissionId: a.id } }), 404);
    await expectApiError(other.client.call("withdrawSubmission", { params: { submissionId: a.id } }), 404);
    expect((await u.client.call("getSubmission", { params: { submissionId: b.id } })).kind).toBe("place");

    // Withdraw while in review: out of the queue too.
    await u.client.call("confirmSubmission", { params: { submissionId: a.id },
      body: { kind: "event", fields: { title: "A gig", category: "events", startsAt: inDays(5), venueName: "Somewhere (made up)" }, hasRights: true } });
    const ca = await candidateOf("event", a.id);
    expect((await u.client.call("withdrawSubmission", { params: { submissionId: a.id } })).ok).toBe(true);
    expect(await env.admin.sql`select 1 from public.verification_queue where candidate_id = ${ca}`).toHaveLength(0);
    expect(await env.admin.sql`select 1 from public.event_submissions where id = ${a.id}`).toHaveLength(0);

    // A curator decides: accepted, and the submitter hears.
    await u.client.call("confirmSubmission", { params: { submissionId: b.id },
      body: { kind: "place", fields: { name: "Test Spot (made up)", category: "drinks", areaName: "Westlands", lat: -1.26, lng: 36.8 }, hasRights: true } });
    const cb = await candidateOf("place", b.id);
    await env.admin.sql`update public.verification_queue set state = 'decided', decision = 'publish', decided_at = now() where candidate_id = ${cb}`;
    const done = await u.client.call("getSubmission", { params: { submissionId: b.id } });
    expect(done.status).toBe("accepted");
    expect(done.decidedAt).not.toBeNull();
    const [n] = await env.admin.sql<{ payload: Record<string, unknown> }[]>`select payload from public.notifications where user_id = ${u.userId} and type = 'submission_decided'`;
    expect(n!.payload).toEqual({ submissionId: b.id, kind: "place", outcome: "accepted" });
    await expectApiError(u.client.call("withdrawSubmission", { params: { submissionId: b.id } }), 409);
  });

  it("a draft nobody sends goes after 7 days, with its poster", async () => {
    const store = new MemoryPosterStore();
    setPosterStore(store);
    const u = await signIn(env);
    const up = await u.client.call("startPosterUpload", { body: { contentType: "image/webp", bytes: 10 } });
    store.files.set(up.posterPath, { contentType: "image/webp", data: new Uint8Array(10) });
    const s = await u.client.call("createSubmission", { body: { kind: "event", channel: "app", posterPath: up.posterPath } });
    const kept = await u.client.call("createSubmission", { body: { kind: "place", channel: "app" } });
    // A sent one is kept, whatever its age.
    await env.admin.sql`update public.place_submissions set status = 'reviewing' where id = ${kept.id}`;
    await env.admin.sql`update public.jobs set run_at = now() - interval '1 second', priority = 0 where kind = 'submissions.expire_draft' and payload ->> 'submissionId' in (${s.id}, ${kept.id})`;
    await env.worker.tick(200);
    expect(await env.admin.sql`select 1 from public.event_submissions where id = ${s.id}`).toHaveLength(0);
    expect(await env.admin.sql`select 1 from public.place_submissions where id = ${kept.id}`).toHaveLength(1);
    const del = await env.admin.sql`select 1 from public.storage_deletions where path = ${up.posterPath}`;
    expect(del).toHaveLength(1);
  });

  it("a reader that fails or returns junk reads nothing", async () => {
    setSubmissionReader({ name: "broken", read: async () => { throw new Error("model down"); } });
    const u = await signIn(env);
    const s = await u.client.call("createSubmission", { body: { kind: "event", channel: "app", link: "https://example.com/gig" } });
    expect(s).toMatchObject({ readFrom: "nothing", fields: {} });
    setSubmissionReader({ name: "junk", read: async () => ({ readFrom: "text", fields: "not an object" as never, confidence: 7 }) });
    const t = await u.client.call("createSubmission", { body: { kind: "event", channel: "app", text: "Something on Friday" } });
    expect(t).toMatchObject({ readFrom: "text", fields: {}, confidence: 1 });
  });
});

describe("the Storage adapter", () => {
  it("asks Supabase Storage for an upload link, a lookup and a download with the service key", async () => {
    const calls: { url: string; method: string; auth: string | null; body: string | null }[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? "GET", auth: new Headers(init?.headers).get("authorization"), body: (init?.body as string) ?? null });
      if (url.includes("/upload/sign/")) return new Response(JSON.stringify({ url: "/object/upload/sign/posters/u/p.png?token=abc" }), { status: 200 });
      if (url.includes("/object/list/")) return new Response(JSON.stringify([{ name: "p.png", metadata: { size: 12, mimetype: "image/png" } }]), { status: 200 });
      return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
    }) as typeof fetch;
    const s = new SupabasePosterStore("http://storage.test", "service-key", f);
    expect((await s.signUpload("u/p.png")).url).toBe("http://storage.test/storage/v1/object/upload/sign/posters/u/p.png?token=abc");
    expect(await s.info("u/p.png")).toEqual({ contentType: "image/png", bytes: 12 });
    expect(await s.info("u/other.png")).toBeNull();
    expect([...(await s.download("u/p.png"))]).toEqual([1, 2, 3]);
    expect(calls.every((c) => c.auth === "Bearer service-key")).toBe(true);
    expect(calls[1]).toMatchObject({ url: "http://storage.test/storage/v1/object/list/posters", body: JSON.stringify({ prefix: "u", search: "p.png", limit: 2 }) });
  });
});

describe("review round 1", () => {
  const event = { title: "A gig", category: "events" as const, startsAt: inDays(6), venueName: "Somewhere (made up)" };

  it("a hold waits; when the held candidate is dropped the submission is closed and the person told", async () => {
    const u = await signIn(env);
    const s = await u.client.call("createSubmission", { body: { kind: "event", channel: "app" } });
    await u.client.call("confirmSubmission", { params: { submissionId: s.id }, body: { kind: "event", fields: event, hasRights: true } });
    const c = await candidateOf("event", s.id);
    // The console's real sequence (B21): the item is decided as hold and the candidate marked held.
    await env.admin.sql`update public.verification_queue set state = 'decided', decision = 'hold', decided_at = now() where candidate_id = ${c}`;
    await env.admin.sql`update public.candidates set decision = 'held', created_at = now() - interval '8 days' where id = ${c}`;
    expect((await u.client.call("getSubmission", { params: { submissionId: s.id } })).status).toBe("in_review");
    // The nightly sweep drops held candidates after 7 days.
    await env.admin.sql`select private.retention_sweep()`;
    const done = await u.client.call("getSubmission", { params: { submissionId: s.id } });
    expect(done.status).toBe("rejected");
    expect(done.decidedAt).not.toBeNull();
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.notifications where user_id = ${u.userId} and type = 'submission_decided'`;
    expect(n!.n).toBe(1);
  });

  it("a published or merged event is linked to its submission", async () => {
    const u = await signIn(env);
    const [placeId] = await seedPlaces(env, 1);
    const a = await u.client.call("createSubmission", { body: { kind: "event", channel: "app" } });
    await u.client.call("confirmSubmission", { params: { submissionId: a.id }, body: { kind: "event", fields: event, hasRights: true } });
    const ca = await candidateOf("event", a.id);
    // As B21 publishes: a new event, its source row under the candidate's source with "candidate:<id>".
    const [ev] = await env.admin.sql<{ id: string }[]>`insert into public.events (title, category, starts_at, city_id, listing_status, label, place_id)
      values ('A gig', 'events', now() + interval '6 days', (select id from public.cities where slug = 'nairobi'), 'live', 'verified', ${placeId!}) returning id`;
    await env.admin.sql`insert into public.event_sources (event_id, source_id, url, evidence) select ${ev!.id}, source_id, ${"candidate:" + ca}, evidence from public.candidates where id = ${ca}`;
    await env.admin.sql`update public.verification_queue set state = 'decided', decision = 'publish', decided_at = now() where candidate_id = ${ca}`;
    const [la] = await env.admin.sql<{ eventId: string; status: string }[]>`select event_id, status from public.event_submissions where id = ${a.id}`;
    expect(la).toEqual({ eventId: ev!.id, status: "accepted" });

    const b = await u.client.call("createSubmission", { body: { kind: "event", channel: "app" } });
    await u.client.call("confirmSubmission", { params: { submissionId: b.id }, body: { kind: "event", fields: event, hasRights: true } });
    const cbid = await candidateOf("event", b.id);
    await env.admin.sql`update public.candidates set decision = 'merged', match_id = ${ev!.id} where id = ${cbid}`;
    await env.admin.sql`update public.verification_queue set state = 'decided', decision = 'merge', decided_at = now() where candidate_id = ${cbid}`;
    const [lb] = await env.admin.sql<{ eventId: string; status: string }[]>`select event_id, status from public.event_submissions where id = ${b.id}`;
    expect(lb).toEqual({ eventId: ev!.id, status: "accepted" });
  });

  it("due times keep to the 09:00-23:00 working day (Nairobi)", () => {
    const at = (iso: string) => Date.parse(iso);
    expect(dueBy(at("2027-02-12T10:00:00+03:00"), true).toISOString()).toBe(new Date("2027-02-12T12:00:00+03:00").toISOString());
    expect(dueBy(at("2027-02-12T22:30:00+03:00"), true).toISOString()).toBe(new Date("2027-02-13T10:30:00+03:00").toISOString());
    expect(dueBy(at("2027-02-13T02:00:00+03:00"), true).toISOString()).toBe(new Date("2027-02-13T11:00:00+03:00").toISOString());
    expect(dueBy(at("2027-02-12T23:30:00+03:00"), true).toISOString()).toBe(new Date("2027-02-13T11:00:00+03:00").toISOString());
    expect(dueBy(at("2027-02-12T10:00:00+03:00"), false).toISOString()).toBe(new Date("2027-02-12T23:00:00+03:00").toISOString());
    expect(dueBy(at("2027-02-12T21:30:00+03:00"), false).toISOString()).toBe(new Date("2027-02-13T23:00:00+03:00").toISOString());
    expect(evidenceText("Call Wanjiku on 0712 345 678 or +254 712 345 678")).toBe("Call Wanjiku on [number removed] or [number removed]");
    expect(evidenceText("x".repeat(700))!.length).toBe(600);
  });

  it("per-person limits stop a flood of submissions", async () => {
    const u = await signIn(env);
    for (let i = 0; i < 8; i++) await u.client.call("createSubmission", { body: { kind: "place", channel: "app" } });
    await expectApiError(u.client.call("createSubmission", { body: { kind: "place", channel: "app" } }), 429, "rate_limited");
  });
});

describe("review round 2", () => {
  it("phone numbers go from the text and every quote; dates and prices stay", async () => {
    expect(evidenceText("Sat 2026-12-12 from 9pm, entry 1 000 - 2 500, 12-12-2026")).toBe("Sat 2026-12-12 from 9pm, entry 1 000 - 2 500, 12-12-2026");
    expect(evidenceText("Tables: 0712 345 678, 0112-345-678, +254 712 345 678, 254712345678, +44 20 7946 0958")).toBe(
      "Tables: [number removed], [number removed], [number removed], [number removed], [number removed]");
    for (const n of ["(0712) 345 678", "0712 34 56 78", "0712 - 345 - 678", "+254 (0) 712 345 678", "call0712345678", "+1 (415) 555-2671", "+44 (0)20 7946 0958", "020 2345678"])
      expect(evidenceText(`Ring ${n} now`)).toMatch(/^Ring (call)?\[number removed\] now$/);
    setSubmissionReader({ name: "quotes", read: async () => ({ readFrom: "text", fields: { title: "Rooftop jazz" }, confidence: 0.6, evidence: { title: "Rooftop jazz, call 0722 000 111" } }) });
    const u = await signIn(env);
    const s = await u.client.call("createSubmission", { body: { kind: "event", channel: "app", text: "Rooftop jazz" } });
    await u.client.call("confirmSubmission", { params: { submissionId: s.id }, body: { kind: "event", fields: { title: "Rooftop jazz", category: "culture", startsAt: inDays(9), venueName: "A roof (made up)" }, hasRights: true } });
    const q = await queueRow(await candidateOf("event", s.id));
    expect(withoutIds(q!.evidence)).not.toContain("0722");
    expect(q!.fields).not.toHaveProperty("status");
    expect(q!.fields.city_id).toBeTruthy();
  });

  it("a user's submission never outranks open data, and a rejected poster loses its reuse consent", async () => {
    const [r] = await env.admin.sql<{ lower: boolean }[]>`
      select private.licence_rank(licence_class) > private.licence_rank('open') and private.licence_rank(licence_class) > private.licence_rank('partner') as lower
        from public.sources where key = 'submissions'`;
    expect(r!.lower).toBe(true);
    const store = new MemoryPosterStore();
    setPosterStore(store);
    const u = await signIn(env);
    const up = await u.client.call("startPosterUpload", { body: { contentType: "image/png", bytes: 10 } });
    store.files.set(up.posterPath, { contentType: "image/png", data: new Uint8Array(10) });
    const s = await u.client.call("createSubmission", { body: { kind: "event", channel: "app", posterPath: up.posterPath } });
    await u.client.call("confirmSubmission", { params: { submissionId: s.id }, body: { kind: "event", fields: { title: "Poster gig", category: "events", startsAt: inDays(9), venueName: "Hall (made up)" }, hasRights: true, consentReusePoster: true } });
    const c = await candidateOf("event", s.id);
    await env.admin.sql`update public.verification_queue set state = 'decided', decision = 'reject', decided_at = now() where candidate_id = ${c}`;
    expect((await u.client.call("getSubmission", { params: { submissionId: s.id } }))).toMatchObject({ status: "rejected", consentReusePoster: false });
  });

  it("a place merged into one we list is linked to it", async () => {
    const u = await signIn(env);
    const [placeId] = await seedPlaces(env, 1);
    const s = await u.client.call("createSubmission", { body: { kind: "place", channel: "app" } });
    await u.client.call("confirmSubmission", { params: { submissionId: s.id }, body: { kind: "place", fields: { name: "Merge me (made up)", category: "food", areaName: "Kilimani", lat: -1.29, lng: 36.78 }, hasRights: true } });
    const c = await candidateOf("place", s.id);
    await env.admin.sql`update public.candidates set decision = 'merged', match_id = ${placeId!} where id = ${c}`;
    await env.admin.sql`update public.verification_queue set state = 'decided', decision = 'merge', decided_at = now() where candidate_id = ${c}`;
    const [row] = await env.admin.sql<{ placeId: string; status: string }[]>`select place_id, status from public.place_submissions where id = ${s.id}`;
    expect(row).toEqual({ placeId, status: "accepted" });
  });
});
