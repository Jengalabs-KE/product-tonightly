/**
 * Tilly's picks keep the host-only rules of createPitch: an `out` member is not a member (404),
 * a friend is refused after K3 (409 plan_closed) while the organiser is not, and a friend may not add
 * places in Simple mode (403) or in a pick-a-time Plan (409). Needs the test database.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { tomorrowEvening } from "../../../../test/helpers";
import type { RecordingSet } from "../agents";
import { askEnv, call, member, seedTagged, type AskEnv } from "./helpers";

let env: AskEnv;
const NO_RECORDINGS: RecordingSet = {};

beforeAll(async () => {
  env = await askEnv();
  await seedTagged(env, { area: "Westlands", tag: "rooftop", category: "drinks", n: 4 });
  await env.rebuild({ recordings: NO_RECORDINGS });
});
afterAll(async () => {
  await env?.close();
});

type Who = Awaited<ReturnType<typeof member>>;

/** An organiser and one friend in a Plan in Westlands. */
async function plan(o: { mode: "simple" | "open"; shape?: "pick_time" }) {
  const org = await member(env);
  const friend = await member(env);
  const [westlands] = await env.admin.sql<{ id: string }[]>`select id from public.areas where name = 'Westlands' limit 1`;
  // A pick-a-time Plan has its one place and the times to choose from.
  const options = o.shape ? await seedTagged(env, { area: "Westlands", tag: "rooftop", category: "drinks", n: 1 }) : undefined;
  const when = tomorrowEvening();
  const { plan: p } = await org.client.call("createPlan", {
    body: { occasion: "drinks", areaId: westlands!.id, mode: o.mode, ...(o.shape ? { shape: o.shape, options, slots: [when.proposedWindow.start] } : {}), ...when },
  });
  await friend.client.call("joinPlan", { body: { linkCode: p.linkCode! } });
  return { org, friend, id: p.id };
}

const picks = (who: Who, planId: string) => call(env, { token: who.token }, "POST", `/plans/${planId}/tilly-picks`, { trigger: "picks" });
const code = (r: { json: Record<string, unknown> }) => (r.json.error as { code?: string } | undefined)?.code;

describe("Tilly's picks: who may ask", () => {
  it("a member who is out gets 404", async () => {
    const p = await plan({ mode: "open" });
    await env.admin.sql`update public.plan_members set state = 'out' where plan_id = ${p.id} and user_id = ${p.friend.userId}`;
    expect((await picks(p.friend, p.id)).status).toBe(404);
  });

  it("after K3 a friend gets 409 plan_closed and the organiser still gets picks", async () => {
    const p = await plan({ mode: "open" });
    // The cutoff was an hour ago, so K3 has passed.
    await env.admin.sql`update public.plans set settings = settings || '{"custom_deadline": true}'::jsonb, deadline = now() - interval '1 hour' where id = ${p.id}`;
    const friend = await picks(p.friend, p.id);
    expect(friend.status).toBe(409);
    expect(code(friend)).toBe("plan_closed");
    const host = await picks(p.org, p.id);
    expect(host.status).toBe(200);
    expect(host.json.kind).toBe("picked");
  });

  it("before K3 a friend in an open Plan gets picks", async () => {
    const p = await plan({ mode: "open" });
    const r = await picks(p.friend, p.id);
    expect(r.status).toBe(200);
    expect(r.json.kind).toBe("picked");
  });

  it("in Simple mode a friend gets 403 unless the organiser allowed suggestions; the organiser is not stopped", async () => {
    const p = await plan({ mode: "simple" });
    expect((await picks(p.friend, p.id)).status).toBe(403);
    expect((await picks(p.org, p.id)).status).toBe(200);
    await env.admin.sql`update public.plans set settings = settings || '{"suggest_another": true}'::jsonb where id = ${p.id}`;
    expect((await picks(p.friend, p.id)).status).toBe(200);
  });

  it("in a pick-a-time Plan a friend gets 409: the organiser sets the place", async () => {
    const p = await plan({ mode: "open", shape: "pick_time" });
    const r = await picks(p.friend, p.id);
    expect(r.status).toBe(409);
    expect(code(r)).toBe("conflict");
  });
});
