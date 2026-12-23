/**
 * A takedown can land while a place submission is being queued. The database does not store a
 * candidate matched to a removed place (ps2013, gap G9), so the queue must never be left holding
 * such a match: no crash, whichever of the two gets there first.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { queueSubmission, type QueueInput } from "../../src/modules/submissions/queue";
import { DbCatalog } from "../../src/modules/ask/catalog";
import { nairobi, seedEvent, seedPlaces, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function livePlace(): Promise<{ id: string; name: string }> {
  const [id] = await seedPlaces(env, 1);
  const [p] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${id!}`;
  return { id: id!, name: p!.name };
}

async function submissionOf(name: string): Promise<QueueInput> {
  return {
    kind: "place", submissionId: randomUUID(), cityId: await nairobi(env), fields: { name, category: "food" },
    link: null, text: null, posterPath: null, confidence: null, fieldEvidence: {}, readerFlags: [],
  };
}

const queue = (q: QueueInput) => env.admin.service(null, (tx) => queueSubmission(tx, q));

const takeDown = async (placeId: string) => {
  await env.admin.sql`update public.places set listing_status = 'removed' where id = ${placeId}`;
};

async function queued(candidateId: string) {
  const [row] = await env.admin.sql<{ matchId: string | null; state: string }[]>`
    select c.match_id, q.state from public.candidates c join public.verification_queue q on q.candidate_id = c.id
     where c.id = ${candidateId}`;
  return row;
}

/** Returns once `work` has finished, or a statement like `statement` is waiting for a lock. */
async function finishedOrWaiting(work: Promise<unknown>, statement: string): Promise<void> {
  let finished = false;
  const done = () => {
    finished = true;
  };
  void work.then(done, done);
  for (let i = 0; i < 200 && !finished; i++) {
    const waiting = await env.admin.sql`
      select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and query ilike ${statement}`;
    if (waiting.length) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  if (!finished) throw new Error("neither finished nor waiting for a lock");
}

describe("a place submission and a takedown of the place it names", () => {
  it("a live place is matched; once it is removed the next submission is queued without a match", async () => {
    const p = await livePlace();
    expect(await queued(await queue(await submissionOf(p.name)))).toEqual({ matchId: p.id, state: "open" });
    await takeDown(p.id);
    expect(await queued(await queue(await submissionOf(p.name)))).toEqual({ matchId: null, state: "open" });
  });

  it("a takedown still being saved: the submission waits for it, then is queued without a match", async () => {
    const p = await livePlace();
    const q = await submissionOf(p.name);
    let updated!: () => void;
    let commit!: () => void;
    const isUpdated = new Promise<void>((r) => (updated = r));
    const mayCommit = new Promise<void>((r) => (commit = r));
    const takedown = env.admin.sql.begin(async (tx) => {
      await tx`update public.places set listing_status = 'removed' where id = ${p.id}`;
      updated();
      await mayCommit;
    });
    await isUpdated;
    const sending = queue(q);
    await finishedOrWaiting(sending, "%from public.places%for share%");
    commit();
    await takedown;
    expect(await queued(await sending)).toEqual({ matchId: null, state: "open" });
  });

  it("a takedown right after the match is picked: no crash, and nothing stays matched to the removed place", async () => {
    const p = await livePlace();
    const q = await submissionOf(p.name);
    let takedown: Promise<void> | undefined;
    await env.admin.service(null, (tx) => {
      // The same transaction, with the takedown started as soon as the match has been read.
      const racing = new Proxy(tx, {
        apply(target, self, args) {
          const query = Reflect.apply(target, self, args) as Promise<unknown>;
          if (takedown || !String(args[0]).includes("from public.places")) return query;
          return query.then(async (rows) => {
            takedown = takeDown(p.id);
            await finishedOrWaiting(takedown, "update public.places set listing_status%");
            return rows;
          });
        },
      });
      return queueSubmission(racing, q);
    });
    expect(takedown).toBeDefined();
    await takedown;
    expect(await env.admin.sql`select 1 from public.candidates where match_id = ${p.id}`).toHaveLength(0);
  });
});

describe("a question that may be a removed listing warns the curator (pf18)", () => {
  const NOTE = "may be a removed listing: check before publishing";

  /** The same event and place, sent by a person and found by the finder. Returns the candidate IDs. */
  async function askAll(ev: { title: string; startsAt: string }, placeName: string): Promise<string[]> {
    const base = { submissionId: randomUUID(), cityId: await nairobi(env), link: null, text: null, posterPath: null, confidence: null, fieldEvidence: {}, readerFlags: [] };
    const sent = [
      await queue({ ...base, kind: "event", fields: { title: ev.title, category: "nightlife", startsAt: ev.startsAt } } as QueueInput),
      await queue({ ...base, kind: "place", fields: { name: placeName, category: "food" } } as QueueInput),
    ];
    const finder = new DbCatalog(env.deps);
    const found = { sources: [], confidence: 0.6, foundBy: randomUUID() };
    for (const item of [
      { ...found, kind: "event" as const, name: ev.title, fields: { start: ev.startsAt } },
      { ...found, kind: "place" as const, name: placeName, fields: {} },
    ]) {
      const { queueId } = await finder.insert(item);
      const [q] = await env.admin.sql<{ id: string }[]>`select candidate_id as id from public.verification_queue where id = ${queueId}`;
      sent.push(q!.id);
    }
    return sent;
  }
  const seen = async (ids: string[]) =>
    Promise.all(ids.map(async (id) => {
      const [c] = await env.admin.sql<{ notes: string[] | null; state: string }[]>`
        select c.evidence -> 'notes' as notes, q.state from public.candidates c join public.verification_queue q on q.candidate_id = c.id where c.id = ${id}`;
      return c ? [c.state, ...(c.notes ?? [])] : ["gone"];
    }));

  async function listed() {
    const p = await livePlace();
    const id = await seedEvent(env, p.id);
    const title = `Made-up Night ${randomUUID()}`;
    const [e] = await env.admin.sql<{ startsAt: string }[]>`
      update public.events set title = ${title} where id = ${id}
      returning to_char(starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as starts_at`;
    const remove = async () => {
      await env.admin.sql`update public.events set listing_status = 'removed' where id = ${id}`;
      await takeDown(p.id);
    };
    return { ev: { title, startsAt: e!.startsAt }, place: p.name, remove };
  }

  it("asked before the removal: the questions stay open, with the note", async () => {
    const l = await listed();
    const ids = await askAll(l.ev, l.place);
    expect(await seen(ids)).toEqual([["open"], ["open"], ["open"], ["open"]]);
    await l.remove();
    // A person's place submission was matched to the place, so it goes with it (ps2013), as before.
    expect(await seen(ids)).toEqual([["open", NOTE], ["gone"], ["open", NOTE], ["open", NOTE]]);
  });

  it("asked after the removal: every one has the note", async () => {
    const l = await listed();
    await l.remove();
    expect(await seen(await askAll(l.ev, l.place))).toEqual(Array(4).fill(["open", NOTE]));
  });

  it("a start the finder has day first with slashes is asked about: no guessed date, and the name is enough for the note (pxdrill)", async () => {
    const l = await listed();
    await l.remove();
    const [y, m, d] = l.ev.startsAt.slice(0, 10).split("-");
    const { queueId } = await new DbCatalog(env.deps).insert({
      kind: "event", name: l.ev.title, fields: { start: `${d}/${m}/${y}` }, sources: [], confidence: 0.6, foundBy: randomUUID(),
    });
    const [c] = await env.admin.sql<{ fields: Record<string, unknown>; notes: string[]; urgent: boolean }[]>`
      select c.fields, c.evidence -> 'notes' as notes, q.urgent from public.candidates c join public.verification_queue q on q.candidate_id = c.id where q.id = ${queueId}`;
    expect(c!.fields).not.toHaveProperty("starts_at");
    expect(c!.notes).toEqual([`start as written: ${d}/${m}/${y}. Check the day and the month`, NOTE]);
    expect(c!.urgent).toBe(false);
  });
});
