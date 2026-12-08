/**
 * B17 against the real API (apps/api with B30's Takes module mounted, as B09's request 1 asks), in
 * this process, on its own database. Run: MOBILE_IT_DB=tonightly_b17_it pnpm --filter @tonightly/mobile test:api
 *
 * - A Take written with the composer's body, seen by its author; comments where only the author
 *   replies; reactions; a report.
 * - Account deletion to the end through B37's real route (`POST /me/account-deletion`, as the app
 *   calls it): the request ends every session at once, and B08's nightly job deletes the account,
 *   keeping the Takes as "Former user" only when asked.
 * - "Download my data" (`GET /me/data-export`) hands the app a whole zip.
 */
import { randomUUID } from "node:crypto";
import { ApiCallError } from "@tonightly/contracts";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../../../../api/src/app";
import { loadConfig } from "../../../../../api/src/config";
import { makeDeps } from "../../../../../api/src/deps";
import { connect, type Db } from "../../../../../api/src/lib/db";
import { JoseIdTokenVerifier, MemoryStorage, MockSmsProvider, silentLogger } from "../../../../../api/src/lib/providers";
import { mountTakes } from "../../../../../api/src/modules/takes";
import { makeClient, sessionClient } from "../../../shell/api";
import { memoryKv } from "../../../shell/kv.web";
import { SessionStore } from "../../../shell/session";
import { createBody, EMPTY } from "../../takes/model";
import { makeB17Client } from "../data/caller";

const DB = process.env.MOBILE_IT_DB ?? "tonightly_mobile_it";
// This test writes places and runs the deletion job: never on the shared database.
if (!/^[a-z_][a-z0-9_]{2,40}$/.test(DB) || DB === "postgres") throw new Error("MOBILE_IT_DB must be a private database, never postgres");
const URL_ = `postgresql://postgres:postgres@127.0.0.1:54422/${DB}`;
const PLACE = randomUUID();

let db: Db;
let app: ReturnType<typeof buildApp>;
let sms: MockSmsProvider;

beforeAll(async () => {
  const config = loadConfig({ TONIGHTLY_ENV: "test", DATABASE_URL: URL_, TRUST_PROXY: "1", SMS_MAX_PER_HOUR: "100000", SMS_MAX_PER_DAY: "100000" });
  sms = new MockSmsProvider();
  db = connect(URL_, { max: 4 });
  const deps = makeDeps({ config, db, sms, idTokens: JoseIdTokenVerifier.local({ keys: [] }, {}), storage: new MemoryStorage(), log: silentLogger });
  app = buildApp(deps);
  mountTakes(app, deps);
  // One made-up restaurant, open all week.
  const hours = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), ["00:00-23:59"]]));
  await db.sql`insert into public.places (id, name, category, subcategory, location, status, listing_status, confidence, hours, country)
               values (${PLACE}, 'Test Grill', 'food', 'grill', extensions.st_setsrid(extensions.st_makepoint(36.8, -1.26), 4326)::extensions.geography,
                       'open', 'live', 0.95, ${db.sql.json(hours)}, 'KE')`;
  // B17's client calls fetch directly: send its calls into the API in this process.
  vi.stubGlobal("fetch", ((url: string, init?: RequestInit) => app.request(url.replace(/^https?:\/\/[^/]+/, ""), {
    ...init, headers: { ...(init?.headers as Record<string, string>), "x-forwarded-for": `10.17.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}` },
  })) as typeof fetch);
});
afterAll(async () => {
  vi.unstubAllGlobals();
  if (db) await db.sql`delete from public.places where id = ${PLACE}`.catch(() => undefined);
  await db?.close();
});

async function person(name: string) {
  const f = ((url: string, init?: RequestInit) => app.request(url, init)) as typeof fetch;
  const kv = memoryKv();
  const deviceId = `it-b17-${Math.random().toString(36).slice(2, 10)}`;
  const cd = { deviceId, fetch: f, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId, platform: "android", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  const phone = `+2540001${String(Math.floor(Math.random() * 100_000)).padStart(5, "0")}`;
  await session.startPhone(phone);
  const s = await session.verifyPhone(phone, sms.lastCode(phone)!);
  const api = sessionClient(session, cd);
  await api.call("updateMe", { body: { firstName: name } });
  return { id: s.user.id, session, api, b17: makeB17Client(session, deviceId, "http://api.test"), kv };
}

describe("B17 on the real API", () => {
  it("a Take from the composer's body; comments only the author answers; reactions and a report", async () => {
    const asha = await person("Asha");
    const brian = await person("Brian");
    const crit = await asha.b17.call("getCriteria", { query: { placeId: PLACE } });
    expect(crit.criteria.map((c) => c.key)).toEqual(["food", "service", "vibe", "value"]);

    const { take } = await asha.b17.call("createTake", { body: createBody({ ...EMPTY, overall: 4.5, text: "Lamb chops were unreal.", criteria: { food: 5 } }, { kind: "place", id: PLACE }) });
    expect(take).toMatchObject({ mine: true, overall: 4.5, text: "Lamb chops were unreal.", status: "live" });
    expect((await asha.b17.call("listMyTakes")).takes.map((t) => t.id)).toContain(take.id);

    const { comment } = await brian.b17.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Did you book?" } });
    // Brian may not answer comments on Asha's Take; Asha may.
    await expect(brian.b17.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Me again", parentId: comment.id } })).rejects.toBeInstanceOf(ApiCallError);
    const reply = await asha.b17.call("createTakeComment", { params: { takeId: take.id }, body: { body: "Walked in at 7.", parentId: comment.id } });
    expect(reply.comment).toMatchObject({ parentId: comment.id, byTakeAuthor: true });

    const r = await brian.b17.call("reactToTake", { params: { takeId: take.id, kind: "yummy" } });
    expect(r).toMatchObject({ counts: { yummy: 1 }, mine: ["yummy"] });
    // Friends-only reactions need a mutual follow.
    await expect(brian.b17.call("reactToTake", { params: { takeId: take.id, kind: "love_your_writing" } })).rejects.toBeInstanceOf(ApiCallError);

    const rep = await brian.b17.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "fake" } });
    expect(rep.report.status).toBe("open");
  });

  it("delete my account: signed out at once, gone after the nightly job; Takes kept only when asked", async () => {
    const keep = await person("Keeper");
    const gone = await person("Goner");
    const t1 = (await keep.b17.call("createTake", { body: createBody({ ...EMPTY, overall: 4 }, { kind: "place", id: PLACE }) })).take;
    const t2 = (await gone.b17.call("createTake", { body: createBody({ ...EMPTY, overall: 2 }, { kind: "place", id: PLACE }) })).take;

    // Before deleting: the download is a whole zip with a plain file name.
    const file = await keep.b17.call("downloadMyData");
    expect([...file.bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    expect(file.fileName).toMatch(/^plansy-data-\d{4}-\d{2}-\d{2}\.zip$/);

    const r = await keep.b17.call("requestAccountDeletion", { body: { confirm: "DELETE", keepTakes: true } });
    await gone.b17.call("requestAccountDeletion", { body: { confirm: "DELETE", keepTakes: false } });
    expect(r).toMatchObject({ scheduled: true, keepTakes: true });
    expect(r.dueBy).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // The rest of the API treats the asking session as signed out: the phone's next call is refused and its session clears.
    await expect(keep.api.call("getMe")).rejects.toMatchObject({ status: 401 });
    expect(keep.session.getState().status).toBe("signedOut");
    // The profile is hidden at once (B09 reads only live accounts).
    const other = await person("Viewer");
    await expect(other.api.call("getUser", { params: { userId: keep.id } })).rejects.toMatchObject({ status: 404 });

    // The nightly job, run as if the 7 days had passed.
    await db.sql`update public.users set deleted_at = now() - interval '1 minute' where id in ${db.sql([keep.id, gone.id])}`;
    await db.sql`select private.delete_due_accounts()`;
    const users = await db.sql`select id from public.users where id in ${db.sql([keep.id, gone.id])}`;
    expect(users).toHaveLength(0);
    const takes = await db.sql<{ id: string; authorId: string | null; formerUser: boolean }[]>`select id, author_id, former_user from public.takes where id in ${db.sql([t1.id, t2.id])}`;
    expect(takes).toEqual([{ id: t1.id, authorId: null, formerUser: true }]);
    // The kept Take reads as "Former user": no name, no photo.
    const seen = await other.b17.call("getTake", { params: { takeId: t1.id } });
    expect(seen.take).toMatchObject({ author: null, formerUser: true });
  });
});
