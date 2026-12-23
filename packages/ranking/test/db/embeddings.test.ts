import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HashingEmbedder, hashEmbed } from "../../src/embeddings/hashing.js";
import { runEmbeddingJob } from "../../src/embeddings/job.js";
import { inTx, openDb, personId } from "./setup.js";

let db: pg.Client;
beforeAll(async () => {
  db = await openDb();
});
afterAll(async () => {
  await db.end();
});

const count = async (sql: string, args: unknown[] = []) => Number((await db.query<{ n: string }>(sql, args)).rows[0]!.n);

describe("embeddings job", () => {
  it("embeds every document and taste profile, and stops when nothing is left", async () => {
    await inTx(db, async () => {
      const res = await runEmbeddingJob(db, new HashingEmbedder(), { batch: 100 });
      expect(res.embedded.place).toBeGreaterThan(250);
      expect(res.embedded.event).toBeGreaterThan(100);
      expect(res.embedded.taste).toBeGreaterThan(20);
      // Live listings only: a hidden or removed listing's text is never sent to the provider.
      expect(await count("select count(*) as n from ranking.place_docs d join public.places p on p.id = d.place_id where p.listing_status = 'live' and d.embedding is null")).toBe(0);
      expect(await count("select count(*) as n from ranking.place_docs d join public.places p on p.id = d.place_id where p.listing_status <> 'live' and d.embedding is not null")).toBe(0);
      const again = await runEmbeddingJob(db, new HashingEmbedder());
      expect(again.embedded).toEqual({ place: 0, event: 0, taste: 0 });
    });
  });

  it("drops a vector as soon as the text it came from changes", async () => {
    await inTx(db, async () => {
      await runEmbeddingJob(db, new HashingEmbedder(), { kinds: ["place"] });
      const id = (await db.query<{ id: string }>("select place_id as id from ranking.place_docs order by place_id limit 1")).rows[0]!.id;
      await db.query("update public.places set description = 'Now a completely different description' where id = $1", [id]);
      expect(await count("select count(*) as n from ranking.place_docs where place_id = $1 and embedding is null", [id])).toBe(1);
      const backlog = (await db.query<{ id: string }>("select id from ranking.embedding_backlog('place', 10)")).rows.map((r) => r.id);
      expect(backlog).toContain(id);
    });
  });

  it("refuses a vector made from old text, and one from another model", async () => {
    await inTx(db, async () => {
      const row = (await db.query<{ id: string; text_hash: string }>("select id, text_hash from ranking.embedding_backlog('place', 1)")).rows[0]!;
      const item = (hash: string) => JSON.stringify([{ id: row.id, text_hash: hash, embedding: hashEmbed("x") }]);
      expect(Number((await db.query("select ranking.store_embeddings('place', 'hash-v1', $1::jsonb) as n", [item("not-the-hash")])).rows[0]!.n)).toBe(0);
      await expect(db.query("select ranking.store_embeddings('place', 'another-model', $1::jsonb)", [item(row.text_hash)])).rejects.toThrow(/not the one in use/);
    });
  });

  it("changing the model in use clears every stored vector", async () => {
    await inTx(db, async () => {
      await runEmbeddingJob(db, new HashingEmbedder(), { kinds: ["place", "taste"] });
      await db.query(`update public.app_config set value = '{"model":"bakeoff-winner","dims":1024}' where key = 'search.embedding' and scope = 'global'`);
      expect(await count("select count(*) as n from ranking.place_docs where embedding is not null")).toBe(0);
      expect(await count("select count(*) as n from public.taste_profiles where taste_vector is not null")).toBe(0);
      await expect(runEmbeddingJob(db, new HashingEmbedder())).rejects.toThrow(/not the model in use/);
    });
  });

  it("a no that arrives while the job writes a person's list: nothing is left of the list", async () => {
    // Committed, not rolled back: two connections must see each other. Everything is undone at the end.
    const id = (await db.query<{ id: string }>("select gen_random_uuid() as id")).rows[0]!.id;
    const other = await openDb();
    const say = (c: pg.Client, yes: boolean) => c.query("insert into public.consents (user_id, type, granted, wording_version, surface) values ($1, 'personalisation', $2, 'C-1', 'test')", [id, yes]);
    const list = () => count("select count(*) as n from ranking.taste_neighbours where user_id = $1", [id]);
    try {
      await db.query("insert into auth.users (id) values ($1)", [id]);
      await db.query("insert into public.users (id, kind, first_name, city_id, declared_18_plus) values ($1, 'member', 'Testy', (select id from public.cities where slug = 'nairobi'), true)", [id]);
      await say(db, true);
      await db.query("insert into public.taste_profiles (user_id, top_tags) values ($1, '{rooftop}')", [id]);
      await runEmbeddingJob(db, new HashingEmbedder(), { kinds: ["place", "taste"] });
      expect(await list()).toBeGreaterThan(0);

      // One place to embed again, so the lists are worked out again; the new list is not committed yet.
      await db.query("update ranking.place_docs set embedding = null, embedding_model = null, embedded_hash = null where place_id = (select place_id from ranking.place_docs where embedding is not null limit 1)");
      await db.query("begin");
      expect((await runEmbeddingJob(db, new HashingEmbedder(), { kinds: ["place"] })).tasteNeighbours).toBeGreaterThan(0);
      // The withdrawal, in the order the API does it.
      const no = (async () => {
        await other.query("begin");
        await other.query("select pg_advisory_xact_lock(hashtext($1))", [`personalisation:${id}`]);
        await say(other, false);
        await other.query("select ranking.refresh_taste_neighbours($1, 1)", [id]);
        await other.query("delete from public.taste_profiles where user_id = $1", [id]);
        await other.query("commit");
      })();
      await new Promise((r) => setTimeout(r, 500));
      await db.query("commit");
      await no;
      expect(await list()).toBe(0);
    } finally {
      await db.query("rollback");
      await other.end();
      await db.query("delete from public.users where id = $1", [id]);
      await db.query("delete from auth.users where id = $1", [id]);
      await db.query("delete from ranking.taste_neighbours");
      await db.query("update public.taste_profiles set taste_vector = null where taste_vector is not null");
      await db.query("update ranking.place_docs set embedding = null, embedding_model = null, embedded_hash = null where embedding is not null");
    }
  });

  it("a taste vector moves For You towards the person's picks", async () => {
    await inTx(db, async () => {
      await runEmbeddingJob(db, new HashingEmbedder());
      const n = await count("select count(*) as n from public.taste_profiles where user_id = $1 and taste_vector is not null", [personId("kevin")]);
      expect(n).toBe(1);
      // The job also stores Kevin's nearest places by taste vector, which For You reads.
      expect(await count("select count(*) as n from ranking.taste_neighbours where user_id = $1", [personId("kevin")])).toBe(100);
      const near = (await db.query<{ id: string }>("select place_id as id from ranking.taste_neighbours where user_id = $1 order by sim desc limit 1", [personId("kevin")])).rows[0]!.id;
      const fy = (await db.query<{ taste: string | null }>(
        "select parts ->> 'taste' as taste from ranking.feed($1, 'for_you', $2::jsonb) where id = $3",
        [personId("kevin"), JSON.stringify({ at: "2027-02-05T16:00:00Z", limit: 300 }), near])).rows;
      if (fy.length) expect(Number(fy[0]!.taste)).toBeGreaterThan(0);
    });
  });
});
