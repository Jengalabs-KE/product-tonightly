import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Db, codeOf, expectOk, fixtures } from "./harness.ts";

const db = new Db();
beforeAll(() => db.open());
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

const poster = (flag: string) => fixtures.posters.find((p) => p.expected.flags.includes(flag))!;

function eventFields(title: string, startsInH = 30) {
  return {
    title,
    category: "nightlife",
    starts_at: new Date(Date.now() + startsInH * 3_600_000).toISOString(),
    venue_text: "Pulse Club, Westlands",
    organiser_name: "Red Earth Events (fixture)",
    price_from_minor: 100_000,
    ticket_url: "https://tickets.example.test/amapiano",
  };
}

describe("verification queue: decisions", () => {
  it("publish makes a live, Verified event with its source sighting, and logs who did it", async () => {
    const p = poster("age_18_imagery");
    const { item, candidate } = await db.queueItem({
      kind: "event",
      fields: { ...eventFields(p.expected.title), age_limit: 18 },
      evidence: { text: `${p.expected.title} at ${p.expected.venue_text}`, fields: { title: { quote: p.expected.title } } },
      reasons: ["age_18_imagery"],
    });
    const r = expectOk(await db.act("curator", "queue.decide", { itemId: item, decision: "publish" }));
    const rec = r.record as { table: string; id: string };
    expect(rec.table).toBe("events");
    const ev = await db.one<{ listing_status: string; label: string; age_limit: number }>(
      `select listing_status, label, age_limit from public.events where id = $1`, [rec.id]);
    expect(ev).toMatchObject({ listing_status: "live", label: "verified", age_limit: 18 });
    const sightings = await db.q(`select source_id from public.event_sources where event_id = $1`, [rec.id]);
    expect(sightings).toHaveLength(1);
    const q = await db.one<{ state: string; decision: string; decided_by: string }>(
      `select state, decision, decided_by from public.verification_queue where id = $1`, [item]);
    expect(q).toEqual({ state: "decided", decision: "publish", decided_by: db.world.users.curator });
    const log = await db.audit("admin.queue.decide", item);
    expect(log).toHaveLength(1);
    expect(log[0]!.actor).toBe(db.world.users.curator);
    expect(log[0]!.detail).toMatchObject({ decision: "publish", candidate_id: candidate, staff_role: "curator" });
  });

  it("an item can be decided once; a second curator gets a conflict", async () => {
    const { item } = await db.queueItem({ kind: "event", fields: eventFields("Rooftop House Sessions") });
    expectOk(await db.act("curator", "queue.decide", { itemId: item, decision: "publish" }));
    expect(codeOf(await db.act("curator2", "queue.decide", { itemId: item, decision: "reject", reason: "Duplicate" }))).toBe("conflict");
  });

  it("edit and publish stores the curator's corrections as our own values on the place", async () => {
    const v = fixtures.tables.places[5]!;
    const { item } = await db.queueItem({
      kind: "place",
      source: db.world.vendor,
      fields: { name: `${v.name} Lounge`, category: v.category, lat: v.location.lat, lng: v.location.lng, phone: "+254700000999" },
      reasons: ["new_venue"],
    });
    const r = expectOk(await db.act("curator", "queue.decide", {
      itemId: item, decision: "edit_publish", edits: { name: v.name, website: "https://venue.example.test" },
    }));
    const id = (r.record as { id: string }).id;
    const place = await db.one<{ name: string; website: string; listing_status: string; last_verified: string | null }>(
      `select name, website, listing_status, last_verified from public.places where id = $1`, [id]);
    expect(place).toMatchObject({ name: v.name, website: "https://venue.example.test", listing_status: "live" });
    expect(place.last_verified).not.toBeNull();
    const winners = await db.q<{ field: string; key: string }>(
      `select v.field, s.key from public.place_field_values v join public.sources s on s.id = v.source_id
        where v.place_id = $1 and v.is_current order by v.field`, [id]);
    expect(winners.find((w) => w.field === "name")?.key).toBe("staff");
    expect(winners.find((w) => w.field === "phone")?.key).not.toBe("staff"); // the vendor's, still purgeable
    const q = await db.one<{ edit_diff: Record<string, unknown> }>(`select edit_diff from public.verification_queue where id = $1`, [item]);
    expect(q.edit_diff).toEqual({ name: v.name, website: "https://venue.example.test" });
  });

  it("edit and publish refuses fields that cannot be set and needs at least one edit", async () => {
    const { item } = await db.queueItem({ kind: "event", fields: eventFields("Usiku wa Taarab") });
    expect(codeOf(await db.act("curator", "queue.decide", { itemId: item, decision: "edit_publish", edits: {} }))).toBe("invalid");
    expect(codeOf(await db.act("curator", "queue.decide", { itemId: item, decision: "edit_publish", edits: { listing_status: "live" } }))).toBe("invalid");
  });

  it("reject needs a reason and marks the candidate rejected", async () => {
    const p = poster("payment_to_personal_number");
    const { item, candidate } = await db.queueItem({
      kind: "event",
      fields: eventFields(p.expected.title),
      reasons: ["payment_to_personal_number", "paid_business_event_unknown_organiser"],
    });
    expect(codeOf(await db.act("curator", "queue.decide", { itemId: item, decision: "reject" }))).toBe("invalid");
    expectOk(await db.act("curator", "queue.decide", { itemId: item, decision: "reject", reason: "Looks like a scam (payment to a personal number)" }));
    expect((await db.one<{ decision: string }>(`select decision from public.candidates where id = $1`, [candidate])).decision).toBe("rejected");
    expect((await db.q(`select 1 from public.events where title = $1`, [p.expected.title])).length).toBe(0);
  });

  it("merge adds the candidate as a new sighting of an event we have", async () => {
    const { item, candidate } = await db.queueItem({
      kind: "event",
      fields: { ...eventFields("Same night, second source"), ticket_url: "https://other.example.test/night" },
      matchId: db.world.event,
    });
    expect(codeOf(await db.act("curator", "queue.decide", { itemId: item, decision: "merge" }))).toBe("invalid");
    expectOk(await db.act("curator", "queue.decide", { itemId: item, decision: "merge", mergeInto: db.world.event }));
    const n = await db.q(`select 1 from public.event_sources where event_id = $1`, [db.world.event]);
    expect(n).toHaveLength(1);
    expect((await db.one<{ decision: string }>(`select decision from public.candidates where id = $1`, [candidate])).decision).toBe("merged");
  });

  it("publish and merge never say an event was checked at the moment of the click (pxread1)", async () => {
    const read = "2026-12-01T08:00:00.000Z";
    const old = "2026-11-28T08:00:00.000Z";
    const dates = async (id: unknown) => {
      const e = await db.one<{ last_checked: Date; last_seen: Date; price_from_minor: string }>(`select last_checked, last_seen, price_from_minor from public.events where id = $1`, [id]);
      return { checked: e.last_checked.toISOString(), seen: e.last_seen.toISOString(), price: Number(e.price_from_minor) };
    };
    const find = async (title: string) => {
      const q = await db.queueItem({ kind: "event", fields: { ...eventFields(title), ticket_url: `https://tickets.example.test/${title.length}` } });
      await db.q(`update public.candidates set fetched_at = $2 where id = $1`, [q.candidate, read]);
      return q.item;
    };
    for (const edits of [undefined, { price_from_minor: 5000 }]) {
      const r = expectOk(await db.act("curator", "queue.decide", { itemId: await find(edits ? "Night one" : "Night eleven"), decision: edits ? "edit_publish" : "publish", ...(edits ? { edits } : {}) }));
      expect(await dates((r.record as { id: string }).id)).toEqual({ checked: read, seen: read, price: edits ? 5000 : 100_000 });
    }
    await db.q(`update public.events set last_checked = $2, last_seen = $2, price_from_minor = 7700 where id = $1`, [db.world.event, old]);
    expectOk(await db.act("curator", "queue.decide", { itemId: await find("Night twenty-two"), decision: "merge", mergeInto: db.world.event }));
    expect(await dates(db.world.event)).toEqual({ checked: old, seen: read, price: 7700 });
    const [s] = await db.q<{ last_checked: Date }>(`select last_checked from public.event_sources where event_id = $1`, [db.world.event]);
    expect(s!.last_checked.toISOString()).toBe(read);
  });

  it("merge of a place candidate adds that source's values to the place without overriding ours", async () => {
    expectOk(await db.act("curator", "place.edit", { placeId: db.world.place, changes: { website: "https://ours.example.test" } }));
    const { item } = await db.queueItem({
      kind: "place",
      source: db.world.page,
      fields: { name: "Another name", category: "food", website: "https://page.example.test", phone: "+254700000111" },
    });
    expectOk(await db.act("curator", "queue.decide", { itemId: item, decision: "merge", mergeInto: db.world.place }));
    const p = await db.one<{ website: string; phone: string | null }>(`select website, phone from public.places where id = $1`, [db.world.place]);
    expect(p.website).toBe("https://ours.example.test");
  });

  it("hold keeps the find out of the app and marks the candidate held", async () => {
    const p = poster("private_party_like");
    const { item, candidate } = await db.queueItem({ kind: "event", fields: eventFields(p.expected.title), reasons: ["private_party_like"] });
    expectOk(await db.act("curator", "queue.decide", { itemId: item, decision: "hold", reason: "Asked the organiser" }));
    expect((await db.one<{ decision: string }>(`select decision from public.candidates where id = $1`, [candidate])).decision).toBe("held");
  });

  it("a find from a paused source cannot be published (the source switch holds)", async () => {
    const { item } = await db.queueItem({ kind: "event", fields: eventFields("Paused source night"), source: db.world.vendor });
    await db.q(`update public.sources set paused = true where id = $1`, [db.world.vendor]);
    expect(codeOf(await db.act("curator", "queue.decide", { itemId: item, decision: "publish" }))).toBe("conflict");
  });

  it("take and release an item; a decided item cannot be taken", async () => {
    const { item } = await db.queueItem({ kind: "event", fields: eventFields("Taken night") });
    expectOk(await db.act("curator", "queue.take", { itemId: item }));
    expect((await db.one<{ assigned_to: string; state: string }>(`select assigned_to, state from public.verification_queue where id = $1`, [item])))
      .toEqual({ assigned_to: db.world.users.curator, state: "assigned" });
    expectOk(await db.act("curator2", "queue.take", { itemId: item }));
    const log = await db.audit("admin.queue.take", item);
    expect(log[1]!.detail.held_by_before).toBe(db.world.users.curator);
    expectOk(await db.act("curator2", "queue.release", { itemId: item }));
    expectOk(await db.act("curator", "queue.decide", { itemId: item, decision: "publish" }));
    expect(codeOf(await db.act("curator", "queue.take", { itemId: item }))).toBe("conflict");
  });

  it("a venue change (closure) records the check and closes the place as our own value", async () => {
    const { item } = await db.queueItem({
      kind: "venue_change",
      fields: { place_id: db.world.place, type: "closure_permanent", effective_date: "2027-01-31" },
      reasons: ["closure"],
    });
    const r = expectOk(await db.act("curator", "queue.decide", { itemId: item, decision: "publish" }));
    const vc = await db.one<{ checked_by: string; type: string }>(`select checked_by, type from public.venue_changes where id = $1`, [
      (r.record as { id: string }).id,
    ]);
    expect(vc).toEqual({ checked_by: db.world.users.curator, type: "closure_permanent" });
    expect((await db.one<{ status: string }>(`select status from public.places where id = $1`, [db.world.place])).status).toBe("closed_permanently");
  });
});

describe("spot checks and the source breaker", () => {
  it("records a check once, and over 3% wrong in 20 samples sends the source to human-only", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 20; i++) {
      const r = await db.one<{ id: string }>(
        `insert into public.spot_checks (item_table, item_id, source_id) values ('events', gen_random_uuid(), $1) returning id`,
        [db.world.page]);
      ids.push(r.id);
    }
    for (const id of ids.slice(0, 19)) expectOk(await db.act("curator", "queue.spotCheck", { checkId: id, correct: true }));
    expect(codeOf(await db.act("curator", "queue.spotCheck", { checkId: ids[0], correct: false, errorType: "x" }))).toBe("conflict");
    expect(codeOf(await db.act("curator", "queue.spotCheck", { checkId: ids[19], correct: false }))).toBe("invalid");
    const r = expectOk(await db.act("curator", "queue.spotCheck", { checkId: ids[19], correct: false, errorType: "wrong date" }));
    expect(r.source_breaker_tripped).toBe(true);
    expect((await db.one<{ human_only: boolean }>(`select human_only from public.sources where id = $1`, [db.world.page])).human_only).toBe(true);
  });
});

describe("the queue view", () => {
  it("shows curators the item with its source, and shows a member nothing", async () => {
    const { item } = await db.queueItem({ kind: "event", fields: eventFields("View night", 10), urgent: true });
    const asCurator = await db.asUser<{ id: string; source_name: string; starts_at: string | null }>(
      "curator", `select id, source_name, starts_at from public.admin_queue where id = $1`, [item]);
    expect(asCurator).toHaveLength(1);
    expect(asCurator[0]!.source_name).toBe("Test listings page (fixture)");
    expect(asCurator[0]!.starts_at).not.toBeNull();
    expect(await db.asUser("member", `select id from public.admin_queue where id = $1`, [item])).toHaveLength(0);
    expect(await db.asUser("moderator", `select id from public.admin_queue where id = $1`, [item])).toHaveLength(0);
  });
});
