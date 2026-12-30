/**
 * Whose link stands behind "via NAME", for every order in which an event can reach us (the table in
 * .review/pxvia1-r2.md). The real reader and writer (services/discovery, through test/reader/reader.py) and the
 * real staff steps make each event; the public event page is what is read. Each order says what is shown.
 *
 * P is a partner, Q a second partner, A a ticket site. Every name, address and event is made up. Needs the test
 * database and `uv`, which runs the reader.
 */
import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { randomInt, randomUUID } from "node:crypto";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminApp } from "../../src/modules/admin";
import { ANON_KEY, AUTH_URL, authFetch, staffToken } from "../admin/fake-auth";
import { caller, nairobi, signIn, TEST_DB_URL, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
let reader: ChildProcessWithoutNullStreams;
let answers: AsyncIterator<string>;
let said = "";
const made: string[] = [];
beforeAll(async () => {
  env = await testEnv();
  const root = resolve(__dirname, "../../../..");
  reader = spawn("uv", ["run", "--frozen", "--project", join(root, "services/discovery"), "python", join(root, "apps/api/test/reader/reader.py")], {
    env: { ...process.env, READER_DATABASE_URL: TEST_DB_URL },
  });
  reader.on("error", (e) => (said += `The reader did not start (is uv installed?): ${e.message}`));
  reader.stderr.on("data", (d) => (said += String(d)));
  answers = createInterface({ input: reader.stdout })[Symbol.asyncIterator]();
});
afterAll(async () => {
  reader?.kill();
  // The other test files share this database: none of these events stays in a feed.
  if (made.length) await env.admin.sql`update public.events set listing_status = 'hidden' where id = any(${made}::uuid[]) and listing_status = 'live'`;
  await env.close();
});

interface Source {
  id: string;
  name: string;
  partner: boolean;
  feed: string;
  /** Its own link to the event; null when it sends none. */
  link: string | null;
  /** True: its finds wait for staff, as the first 20 of any source do. */
  new: boolean;
}
const word = () => Array.from({ length: 9 }, () => "bcdfghjklmnpqrstvwxz"[randomInt(20)]).join("");

/** A staff action through the console, as staff run it. */
async function staff(name: string, input: unknown, role = "ops"): Promise<void> {
  const { userId } = await signIn(env);
  await env.admin.sql`insert into public.staff_roles (user_id, role) values (${userId}, ${role})`;
  const res = await adminApp(env.deps, { auth: { url: AUTH_URL, anonKey: ANON_KEY }, fetch: authFetch }).request(`http://api.test/admin/actions/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${await staffToken(userId)}` },
    body: JSON.stringify(input),
  });
  expect(await res.json(), name).toMatchObject({ ok: true });
}
const reason = "A reason for the test";

/** One made-up event and the sources that send it. */
function world() {
  const [title, venue, start] = [`${word()} ${word()} ${word()}`, `${word()} ${word()}`, new Date(Date.now() + (3 * 86_400 + randomInt(86_400)) * 1000).toISOString()];
  let nights = 0;
  const source = (partner: boolean, over: Partial<Source> = {}): Source => {
    const site = `${word()}.example`;
    return { id: `${partner ? "partner" : "tickets"}:${word()}`, name: `Made-up ${word()}`, partner, feed: `https://${site}/feed/all.${partner ? "json" : "ics"}`,
      link: `https://${site}/e/${word()}`, new: false, ...over };
  };
  const w = {
    title, venue, start,
    A: (over?: Partial<Source>) => source(false, over),
    P: (over?: Partial<Source>) => source(true, over),
    /** The reader's round: each of these sources sends the event, and the writer writes what comes of it. */
    async night(...sources: Source[]) {
      const now = new Date(Date.now() + nights++ * 60_000).toISOString();
      reader.stdin.write(`${JSON.stringify({ now, sources: sources.map((s) => ({ ...s, events: [{ id: `${s.id}-1`, title, venue, start, ticket_url: s.link }] })) })}\n`);
      const { value, done } = await answers.next();
      if (done) throw new Error(`The reader stopped. ${said}`);
      const answer = JSON.parse(value) as { errors: string[]; rows: unknown[] };
      expect(answer.errors).toEqual([]);
    },
    async sourceId(s: Source) {
      const [r] = await env.admin.sql<{ id: string }[]>`select id from public.sources where key = ${s.id}`;
      return r!.id;
    },
    /** The one live listing of the event. */
    async eventId(): Promise<string> {
      const rows = await env.admin.sql<{ id: string }[]>`select id from public.events where title = ${title} and listing_status = 'live'`;
      expect(rows, "one live listing").toHaveLength(1);
      made.push(rows[0]!.id);
      return rows[0]!.id;
    },
    /** What the event's page says, and the link the event itself holds. */
    async shown() {
      const { event } = await caller(env).client.call("getEvent", { params: { eventId: await w.eventId() } });
      return { source: event.source, tickets: event.ticketUrl };
    },
    /** The question that waits for staff. */
    async waiting(): Promise<string> {
      const rows = await env.admin.sql<{ id: string }[]>`
        select v.id from public.verification_queue v join public.candidates c on c.id = v.candidate_id
         where c.fields ->> 'title' = ${title} and v.state <> 'decided'`;
      expect(rows, "one question waits").toHaveLength(1);
      return rows[0]!.id;
    },
    publish: async (edits?: Record<string, unknown>) => staff("queue.decide", { itemId: await w.waiting(), decision: edits ? "edit_publish" : "publish", edits }),
    mergeInto: async (eventId: string) => staff("queue.decide", { itemId: await w.waiting(), decision: "merge", mergeInto: eventId }),
    setLink: async (link: string) => staff("event.edit", { eventId: await w.eventId(), changes: { ticket_url: link }, reason }),
    pause: async (s: Source) => staff("source.update", { sourceId: await w.sourceId(s), changes: { paused: true }, reason }),
    /** The source said no: its records are deleted. */
    purge: async (s: Source) => staff("source.purge", { sourceId: await w.sourceId(s), reason }, "founder"),
    /** A listing that did not come through the reader: staff publish what somebody else sent in. */
    async entered(by: "venue" | "submissions" | "staff", link: string | null, into?: string) {
      const fields = { title, category: "events", venue_text: venue, starts_at: start, ...(link ? { ticket_url: link } : {}) };
      const [c] = await env.admin.sql<{ id: string }[]>`
        insert into public.candidates (kind, fields, evidence, source_id, confidence, decision)
        values ('event', ${env.admin.sql.json(fields)}, ${env.admin.sql.json(link ? { ticket_url: "form" } : {})}, (select id from public.sources where key = ${by}), 0.75, 'queued') returning id`;
      await env.admin.sql`insert into public.verification_queue (candidate_id, reason_codes, due_by) values (${c!.id}, '{mid_confidence}', now() + interval '2 hours')`;
      await (into ? w.mergeInto(into) : w.publish());
    },
    /** A's listing and sighting, put there by an older load: the reader's store does not know them. */
    async older(a: Source) {
      const [s] = await env.admin.sql<{ id: string }[]>`
        insert into public.sources (key, type, name, url_or_handle, risk_tier, reliability, licence_class)
        values (${a.id}, 'feed', ${`Discovery: ${a.id}`}, ${`discovery:${a.id}`}, 1, 0.9, 'public_page') returning id`;
      const [e] = await env.admin.sql<{ id: string }[]>`
        insert into public.events (title, category, starts_at, city_id, listing_status, label, venue_text, ticket_url, currency)
        values (${title}, 'events', ${start}, ${await nairobi(env)}, 'live', 'verified', ${venue}, ${a.link}, 'KES') returning id`;
      await env.admin.sql`insert into public.event_sources (event_id, source_id, url, evidence) values (${e!.id}, ${s!.id}, ${a.link}, ${env.admin.sql.json({ ticket_url: "page" })})`;
    },
  };
  return w;
}
type World = ReturnType<typeof world>;
const elsewhere = () => ({ link: `https://${word()}.example/e/${word()}` });
const none = { link: null };

/** The partner's name with this link, which is also the event's own. */
async function own(w: World, p: Source, link = p.link) {
  expect(link).not.toBeNull();
  expect(await w.shown()).toEqual({ source: { name: p.name, url: link }, tickets: link });
}
/** The partner's name and no link, although the event holds one: this one. */
async function nameOnly(w: World, p: Source, tickets: string | null) {
  expect(await w.shown()).toEqual({ source: { name: p.name, url: null }, tickets });
}

describe("a partner alone", () => {
  it("1. P alone: P with its own link", async () => {
    const w = world(), p = w.P();
    await w.night(p);
    await own(w, p);
  });
  it("2. P alone, its tickets on another site: P with its own link", async () => {
    const w = world(), p = w.P(elsewhere());
    await w.night(p);
    await own(w, p);
  });
  it("3. P changes its link: P with the new link", async () => {
    const w = world(), p = w.P();
    await w.night(p);
    const later = { ...p, ...elsewhere() };
    await w.night(later);
    await own(w, later);
  });
  it("4. P waits for staff, who publish it: the name only until the reader's next round, then P with its own link", async () => {
    const w = world(), p = w.P({ new: true });
    await w.night(p);
    await w.publish();
    await nameOnly(w, p, p.link);
    await w.night(p);
    await own(w, p);
  });
});

describe("a partner and a ticket site", () => {
  it("5. A then P: P with its own link, which the reader puts on the event", async () => {
    const w = world(), a = w.A(), p = w.P();
    await w.night(a);
    await w.night(a, p);
    await own(w, p);
  });
  it("6. P then A: P with its own link", async () => {
    const w = world(), a = w.A(), p = w.P();
    await w.night(p);
    await w.night(p, a);
    await own(w, p);
  });
  it("7. both in one night: P with its own link", async () => {
    const w = world(), a = w.A(), p = w.P();
    await w.night(a, p);
    await own(w, p);
  });
  it("8. P with its tickets on another site, then A: P with its own link", async () => {
    const w = world(), a = w.A(), p = w.P(elsewhere());
    await w.night(p);
    await w.night(p, a);
    await own(w, p);
  });
  it("9. A then P, which sends no link: P, no link", async () => {
    const w = world(), a = w.A(), p = w.P(none);
    await w.night(a);
    await w.night(a, p);
    await nameOnly(w, p, a.link);
  });
  it("10. P, which sends no link, then A: P, no link", async () => {
    const w = world(), a = w.A(), p = w.P(none);
    await w.night(p);
    await w.night(p, a);
    await nameOnly(w, p, a.link);
  });
  it("11. both in one night, P sends no link: P, no link", async () => {
    const w = world(), a = w.A(), p = w.P(none);
    await w.night(a, p);
    await nameOnly(w, p, a.link);
  });
  it("12. A's listing from outside the reader's store, then P: P, no link", async () => {
    const w = world(), a = w.A(), p = w.P();
    await w.older(a);
    await w.night(p);
    await nameOnly(w, p, a.link);
  });
  it("13. A published by staff, then P: P, no link", async () => {
    const w = world(), a = w.A({ new: true }), p = w.P();
    await w.night(a);
    await w.publish();
    await w.night(a, p);
    await nameOnly(w, p, a.link);
  });
  it("14. P's feed sits on A's platform and A's link is on the event: P, no link", async () => {
    const w = world(), a = w.A(), p = w.P({ feed: a.feed.replace("all.ics", "partner.json") });
    await w.older(a);
    await w.night(p);
    await nameOnly(w, p, a.link);
  });
});

describe("the ticket site stops, or says no", () => {
  it("15. A then P, then A is paused: P with its own link", async () => {
    const w = world(), a = w.A(), p = w.P();
    await w.night(a);
    await w.night(a, p);
    await w.pause(a);
    await own(w, p);
    await w.night(a, p);
    await own(w, p);
  });
  it("16. A then P, then A is deleted: P with its own link", async () => {
    const w = world(), a = w.A(), p = w.P();
    await w.night(a);
    await w.night(a, p);
    await w.purge(a);
    await own(w, p);
    await w.night(a, p);
    await own(w, p);
  });
  it("17. A's listing from outside, then P, then A is deleted: P, no link", async () => {
    const w = world(), a = w.A(), p = w.P();
    await w.older(a);
    await w.night(p);
    await w.purge(a);
    await nameOnly(w, p, a.link);
    await w.night(p);
    await nameOnly(w, p, a.link);
  });
  it("18. A published by staff, then P, then A is deleted: P, no link", async () => {
    const w = world(), a = w.A({ new: true }), p = w.P();
    await w.night(a);
    await w.publish();
    await w.night(a, p);
    await w.purge(a);
    await nameOnly(w, p, a.link);
    await w.night(a, p);
    await nameOnly(w, p, a.link);
  });
});

describe("they wait for staff together", () => {
  it("19. A and P, which sends no link, are published by staff: P, no link, before the next round", async () => {
    const w = world(), a = w.A({ new: true }), p = w.P({ ...none, new: true });
    await w.night(a, p);
    await w.publish();
    await nameOnly(w, p, a.link);
  });
  it("20. the same, after the next round: P, no link", async () => {
    const w = world(), a = w.A({ new: true }), p = w.P({ ...none, new: true });
    await w.night(a, p);
    await w.publish();
    await w.night(a, p);
    await nameOnly(w, p, a.link);
  });
  it("21. the same, with A paused before staff publish: P, no link, before and after the next round", async () => {
    const w = world(), a = w.A({ new: true }), p = w.P({ ...none, new: true });
    await w.night(a, p);
    await w.pause(a);
    await w.publish();
    await nameOnly(w, p, a.link);
    await w.night(a, p);
    await nameOnly(w, p, a.link);
  });
  it("22. A and P with its own link are published by staff: P with its own link after the next round", async () => {
    const w = world(), a = w.A({ new: true }), p = w.P({ new: true });
    await w.night(a, p);
    await w.publish();
    await nameOnly(w, p, p.link);
    await w.night(a, p);
    await own(w, p);
  });
  it("23. P waits and staff merge it into A's listing: P, no link", async () => {
    const w = world(), a = w.A(), p = w.P({ new: true });
    await w.older(a);
    await w.night(p);
    await w.mergeInto(await w.eventId());
    await nameOnly(w, p, a.link);
    await w.night(p);
    await nameOnly(w, p, a.link);
  });
});

describe("staff change the listing", () => {
  /** Two listings of one event: P's own, and A's, which was entered under the same title later. */
  async function two(w: World, a: Source, p: Source) {
    await w.night(p);
    const ofP = await w.eventId();
    await env.admin.sql`update public.events set listing_status = 'hidden' where id = ${ofP}`;
    await w.older(a);
    const ofA = await w.eventId();
    await env.admin.sql`update public.events set listing_status = 'live' where id = ${ofP}`;
    made.push(ofP, ofA);
    return { ofA, ofP };
  }
  it("24. two listings merged, A's is kept: P, no link", async () => {
    const w = world(), a = w.A(), p = w.P();
    const { ofA, ofP } = await two(w, a, p);
    await staff("merge.create", { kind: "event", keptId: ofA, mergedId: ofP, reason });
    await nameOnly(w, p, a.link);
  });
  it("25. two listings merged, P's is kept: P with its own link", async () => {
    const w = world(), a = w.A(), p = w.P();
    const { ofA, ofP } = await two(w, a, p);
    await staff("merge.create", { kind: "event", keptId: ofP, mergedId: ofA, reason });
    await own(w, p);
  });
  it("26. staff change the link on an event of A and P: P, no link", async () => {
    const w = world(), a = w.A(), p = w.P(), { link } = elsewhere();
    await w.night(a, p);
    await w.setLink(link);
    await nameOnly(w, p, link);
    await w.night(a, p);
    await nameOnly(w, p, link);
  });
  it("27. staff add a link where P sent none: P, no link", async () => {
    const w = world(), p = w.P(none), { link } = elsewhere();
    await w.night(p);
    await w.setLink(link);
    await nameOnly(w, p, link);
    await w.night(p);
    await nameOnly(w, p, link);
  });
  it("28. staff change the link on P's own event while it waits: P, no link", async () => {
    const w = world(), p = w.P({ new: true }), { link } = elsewhere();
    await w.night(p);
    await w.publish({ ticket_url: link });
    await nameOnly(w, p, link);
    await w.night(p);
    await nameOnly(w, p, link);
  });
  it("29. staff change the link on P's own event later: P, no link", async () => {
    const w = world(), p = w.P(), { link } = elsewhere();
    await w.night(p);
    await w.setLink(link);
    await nameOnly(w, p, link);
    await w.night(p);
    await nameOnly(w, p, link);
  });
});

describe("two partners", () => {
  /** One of the two names, and no link: both sent one. */
  async function oneName(w: World, p: Source, q: Source) {
    const { source, tickets } = await w.shown();
    expect([p.name, q.name]).toContain(source?.name);
    expect(source?.url).toBeNull();
    expect([p.link, q.link]).toContain(tickets);
  }
  it("30. P then Q: one name, no link", async () => {
    const w = world(), p = w.P(), q = w.P();
    await w.night(p);
    await w.night(p, q);
    await oneName(w, p, q);
  });
  it("31. Q then P: one name, no link", async () => {
    const w = world(), p = w.P(), q = w.P();
    await w.night(q);
    await w.night(q, p);
    await oneName(w, p, q);
  });
  it("32. both in one night: one name, no link", async () => {
    const w = world(), p = w.P(), q = w.P();
    await w.night(p, q);
    await oneName(w, p, q);
  });
  it("33. P, which sends no link, then Q: Q with its own link", async () => {
    const w = world(), p = w.P(none), q = w.P();
    await w.night(p);
    await w.night(p, q);
    await own(w, q);
  });
});

describe("the venue, a person or staff entered the event", () => {
  it("34. the venue first, then P: P, no link", async () => {
    const w = world(), p = w.P(), { link } = elsewhere();
    await w.entered("venue", link);
    await w.night(p);
    await nameOnly(w, p, link);
  });
  it("35. P first, then the venue: P, no link", async () => {
    const w = world(), p = w.P();
    await w.night(p);
    await w.entered("venue", elsewhere().link, await w.eventId());
    await nameOnly(w, p, p.link);
  });
  it("36. the venue, then P, then A: P, no link", async () => {
    const w = world(), a = w.A(), p = w.P(), { link } = elsewhere();
    await w.entered("venue", link);
    await w.night(p);
    await w.night(p, a);
    await nameOnly(w, p, link);
  });
  it("37. P, then the venue, then A: P, no link", async () => {
    const w = world(), a = w.A(), p = w.P();
    await w.night(p);
    await w.entered("venue", elsewhere().link, await w.eventId());
    await w.night(p, a);
    await nameOnly(w, p, p.link);
  });
  it.each([["38", "a person", "submissions"], ["39", "staff", "staff"]] as const)("%s. %s first, then P: P, no link", async (_, __, by) => {
    const w = world(), p = w.P(), { link } = elsewhere();
    await w.entered(by, link);
    await w.night(p);
    await nameOnly(w, p, link);
  });
  it("40. a person first, then P, then A: P, no link", async () => {
    const w = world(), a = w.A(), p = w.P(), { link } = elsewhere();
    await w.entered("submissions", link);
    await w.night(p);
    await w.night(p, a);
    await nameOnly(w, p, link);
  });
  it("41. staff first, then P, then A: P, no link", async () => {
    const w = world(), a = w.A(), p = w.P(), { link } = elsewhere();
    await w.entered("staff", link);
    await w.night(p);
    await w.night(p, a);
    await nameOnly(w, p, link);
  });
  it.each([["42", "a person's entry", "submissions"], ["43", "staff", "staff"]] as const)("%s. P first, then %s: P with its own link", async (_, __, by) => {
    const w = world(), p = w.P();
    await w.night(p);
    await w.entered(by, elsewhere().link, await w.eventId());
    await own(w, p);
  });
});

describe("the partner's own find", () => {
  it("is missing: the name only", async () => {
    const w = world(), p = w.P();
    await w.night(p);
    await own(w, p);
    await env.admin.sql`delete from public.discovery_item_sources where source_id = ${p.id}`;
    await nameOnly(w, p, p.link);
  });
  it.each([["another link", "https://second.example/e/1"], ["no link", null]])("is there twice and the second one has %s: the name only", async (_, second) => {
    const w = world(), p = w.P();
    await w.night(p);
    await env.admin.sql`
      insert into public.discovery_item_sources (item_id, source_id, member_id, url, licence, fetched_at, facts)
      select item_id, source_id, member_id || '-2', url, licence, fetched_at, facts || ${env.admin.sql.json({ ticket_url: second })}
        from public.discovery_item_sources where source_id = ${p.id}`;
    await nameOnly(w, p, p.link);
    await env.admin.sql`update public.discovery_item_sources set facts = facts || ${env.admin.sql.json({ ticket_url: p.link })} where source_id = ${p.id}`;
    await own(w, p);
  });
  it("is for another event: the name only", async () => {
    const w = world(), p = w.P();
    await w.night(p);
    await env.admin.sql`update public.discovery_items set listing_id = ${randomUUID()} where listing_id = ${await w.eventId()}`;
    await nameOnly(w, p, p.link);
  });
});
