/**
 * B31 submissions: send an event or a missing place by form, link, text or poster; check what was
 * read; it goes to the verification queue for a person; the decision comes back. A fixture reader
 * stands in for the model provider (no key exists), and a memory store for Storage.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { MemoryPosterStore, setPosterStore, SupabasePosterStore } from "../../src/modules/submissions/posters";
import { NoReader, setSubmissionReader, type ReadInput, type SubmissionReader } from "../../src/modules/submissions/reader";
import { reasonCodes } from "../../src/modules/submissions/queue";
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
    expect(q!.fields).toMatchObject({ title: "Jazz on the lawn", category: "culture", starts_at: fields.startsAt, venue_text: "The Garden (made up)", price_from_minor: 50_000, currency: "KES", status: "scheduled" });
    expect(q!.evidence).toMatchObject({ sent_by: "a Tonightly user" });
    expect(JSON.stringify(q!.evidence)).not.toContain(u.userId);
    // The site-form columns are filled in too (Nairobi time).
    const [row] = await env.admin.sql<{ eventName: string; startsOn: string; startsAt: string; price: string; hasRights: boolean }[]>`
      select event_name, to_char(starts_on, 'YYYY-MM-DD') as starts_on, to_char(starts_at, 'HH24:MI') as starts_at, price, has_rights
        from public.event_submissions where id = ${s.id}`;
    expect(row).toEqual({ eventName: "Jazz on the lawn", startsOn: fields.startsAt.slice(0, 10), startsAt: "18:00", price: "KES 500", hasRights: true });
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
    expect(q!.evidence).toMatchObject({ poster_path: `posters/${up.posterPath}` });
    expect(q!.reasonCodes).toContain("age_18_imagery");
    // A poster never sent with a submission is deleted the next day; a used one is kept.
    await env.admin.sql`update public.jobs set run_at = now() - interval '1 second' where kind = 'submissions.orphan_poster' and payload ->> 'path' in (${up.posterPath}, ${big.posterPath})`;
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
    const [d] = await env.admin.sql<{ soon: boolean }[]>`select due_by <= now() + interval '2 hours 1 minute' as soon from public.verification_queue where id = ${q!.id}`;
    expect(d!.soon).toBe(true);
    expect(reasonCodes({ kind: "event", fields: { title: "Surprise birthday at my place, RSVP" }, link: null, text: null, posterPath: null, confidence: null, fieldEvidence: {}, readerFlags: [] })).toEqual(["private_party_like"]);
    expect(reasonCodes({ kind: "event", fields: { title: "Founders breakfast", category: "business", priceFromMinor: 200_000 }, link: null, text: null, posterPath: null, confidence: null, fieldEvidence: {}, readerFlags: [] })).toEqual(["paid_business_event_unknown_organiser"]);
  });
});

describe("places", () => {
  it("a missing place: always a new-venue check, matched to a place we list with the same name", async () => {
    setSubmissionReader(new FixtureReader());
    const u = await signIn(env);
    const s = await u.client.call("createSubmission", { body: { kind: "place", channel: "app", link: "https://example.com/test-corner" } });
    expect(s).toMatchObject({ kind: "place", readFrom: "link", fields: { name: "Test Corner Cafe (made up)", category: "food", areaName: "Kilimani" }, missing: [] });
    await expectApiError(u.client.call("confirmSubmission", { params: { submissionId: s.id }, body: { kind: "place", fields: { name: "Nameless", category: "food" }, hasRights: true } }), 400);
    const [placeId] = await seedPlaces(env, 1);
    const [p] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${placeId!}`;
    const sent = await u.client.call("confirmSubmission", { params: { submissionId: s.id },
      body: { kind: "place", fields: { name: p!.name.toUpperCase(), category: "food", address: "Test Road (made up)", phone: "+254 000 100 200", instagram: "@testcorner" }, hasRights: true } });
    expect(sent.status).toBe("in_review");
    const q = await queueRow(await candidateOf("place", s.id));
    expect(q).toMatchObject({ kind: "place", reasonCodes: ["new_venue"], urgent: false });
    expect(q!.fields).toMatchObject({ name: p!.name.toUpperCase(), category: "food", address: "Test Road (made up)", status: "unverified" });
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
      body: { kind: "place", fields: { name: "Test Spot (made up)", category: "drinks", areaName: "Westlands" }, hasRights: true } });
    const cb = await candidateOf("place", b.id);
    await env.admin.sql`update public.verification_queue set state = 'decided', decision = 'hold', decided_at = now() where candidate_id = ${cb}`;
    expect((await u.client.call("getSubmission", { params: { submissionId: b.id } })).status).toBe("in_review");
    await env.admin.sql`update public.verification_queue set state = 'open', decision = null where candidate_id = ${cb}`;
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
    await env.admin.sql`update public.event_submissions set created_at = now() - interval '8 days' where id = ${s.id}`;
    await env.admin.sql`update public.jobs set run_at = now() - interval '1 second' where kind = 'submissions.expire_draft' and payload ->> 'submissionId' in (${s.id}, ${kept.id})`;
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
