/**
 * Tilly draws no everyday place (shops, offices, clinics): not from our search, not in the early
 * "options" events, and not through a record matched by name to something found on the web.
 * Made-up places only.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fakeIp, nairobi } from "../../../../test/helpers";
import type { FinderAnswer, FinderOption } from "../agents";
import { DbCatalog } from "../catalog";
import { showableEvent, stillShowable } from "../stream";
import { ask, askEnv, seedTagged, type AskEnv, type StreamLine } from "./helpers";

let env: AskEnv;
let goingOut: string[];
let everyday: string[];

beforeAll(async () => {
  env = await askEnv({ liveWeb: false, noModelKey: true });
  goingOut = await seedTagged(env, { area: "Westlands", tag: "rooftop", category: "drinks", n: 2 });
  const shops = await seedTagged(env, { area: "Westlands", tag: "rooftop", category: "other", n: 2 });
  const offices = await seedTagged(env, { area: "Westlands", tag: "rooftop", category: "business", n: 2 });
  await env.admin.sql`update public.places set subcategory = 'coworking_space' where id = any(${offices}::uuid[])`;
  await env.admin.sql`select ranking.refresh_places(${offices}::uuid[])`;
  everyday = [...shops, ...offices];
});
afterAll(async () => {
  await env?.close();
});

const option = (refId: string, origin: "database" | "live" = "database") => ({ refId, origin, kind: "place", title: "Made-up", sources: [] }) as unknown as FinderOption;

describe("Tilly and everyday places", () => {
  it("an Ask answers with going-out places only, in every line it streams", async () => {
    const r = await ask(env, { ip: fakeIp(), deviceId: `dev-${randomUUID()}` }, { text: "rooftop bar in Westlands" });
    expect(r.status).toBe(200);
    const answer = (r.lines.at(-1) as StreamLine).answer;
    expect(answer.kind).toBe("options");
    const shown: string[] = r.lines.flatMap((l: StreamLine) => (l.type === "options" ? l.options : l.type === "answer" ? l.answer.options : [])).map((o: FinderOption) => o.refId);
    expect(shown.length).toBeGreaterThan(0);
    for (const id of everyday) expect(shown).not.toContain(id);
  });

  it("an everyday record is dropped from an early options event and from the answer; the rest stay", async () => {
    const options = [option(goingOut[0]!), option(everyday[0]!), option(everyday[2]!), option("live:made-up", "live")];
    const kept = [goingOut[0]!, "live:made-up"];
    const event = await showableEvent(env.deps, { type: "options", level: 2, options });
    expect(event.type === "options" && event.options.map((o) => o.refId)).toEqual(kept);
    const answer = await stillShowable(env.deps, { kind: "options", options } as unknown as FinderAnswer);
    expect(answer.kind === "options" && answer.options.map((o) => o.refId)).toEqual(kept);
  });

  it("a record the finder reads says when it is everyday, so the finder does not offer it", async () => {
    const catalog = new DbCatalog(env.deps);
    for (const id of everyday) expect(await catalog.get(id)).toMatchObject({ id, everyday: true });
    expect(await catalog.get(goingOut[0]!)).not.toHaveProperty("everyday");
  });

  it("our search for Tilly leaves them out, and a name shared with a shop finds the going-out place", async () => {
    const catalog = new DbCatalog(env.deps);
    const found = await catalog.search({ city: "Nairobi", tags: ["rooftop"], limit: 40 });
    for (const id of everyday) expect(found.data.map((p) => p.id)).not.toContain(id);
    const name = `Made-up Twin ${randomUUID().slice(0, 8)}`;
    const insert = async (category: string, verified: Date) => {
      const [p] = await env.admin.sql<{ id: string }[]>`
        insert into public.places (name, category, location, city_id, listing_status, last_verified)
        values (${name}, ${category}, extensions.st_setsrid(extensions.st_makepoint(36.81, -1.268), 4326)::extensions.geography,
                ${await nairobi(env)}, 'live', ${verified})
        returning id`;
      return p!.id;
    };
    const club = await insert("nightlife", new Date(Date.now() - 86_400_000));
    await insert("other", new Date());
    expect((await catalog.findByName("Nairobi", name))?.id).toBe(club);
  });
});
