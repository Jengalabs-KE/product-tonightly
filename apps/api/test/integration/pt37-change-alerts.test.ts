/**
 * T37 (plan/17, plan/19 3b.3): the organiser's note and change alerts, without alert spam.
 *   - A new time reaches the people Going and Maybe; Can't and the organiser are left out.
 *   - A second change of the same kind, while the first alert still waits to go, adds nothing.
 *   - Editing the note again and again leaves one unread "Note changed" per person.
 * Needs the database. Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, type TestEnv } from "../helpers";
import { crew, ids, scenarioEnv, told } from "../scenarios/driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

async function changes(planId: string, change: string): Promise<string[]> {
  const rows = await env.admin.sql<{ userId: string }[]>`
    select user_id from public.notifications
     where type = 'plan_changed' and payload ->> 'planId' = ${planId} and payload ->> 'change' = ${change} order by user_id`;
  return rows.map((r) => r.userId);
}

/** The plan's window moved by `hours`. */
async function shifted(planId: string, hours: number): Promise<{ start: string; end: string }> {
  const [p] = await env.admin.sql<{ s: Date; e: Date }[]>`select lower(proposed_window) as s, upper(proposed_window) as e from public.plans where id = ${planId}`;
  return { start: new Date(p!.s.getTime() + hours * 3600_000).toISOString(), end: new Date(p!.e.getTime() + hours * 3600_000).toISOString() };
}

describe("T37: a new time", () => {
  it("reaches Going and Maybe only, once while it waits; the same time again is no change", async () => {
    const c = await crew(env);
    await c.brian.client.call("setMyState", { params: { planId: c.planId }, body: { state: "in" } });
    await c.sam.client.call("setMyState", { params: { planId: c.planId }, body: { state: "maybe" } });
    for (const who of [c.akinyi, c.musa]) await who.client.call("setMyState", { params: { planId: c.planId }, body: { state: "out" } });

    await c.org.client.call("updatePlan", { params: { planId: c.planId }, body: { proposedWindow: await shifted(c.planId, 1) } });
    expect(await changes(c.planId, "time")).toEqual(ids([c.brian, c.sam]));

    // Moved again before the first alert went: no second alert.
    await c.org.client.call("updatePlan", { params: { planId: c.planId }, body: { proposedWindow: await shifted(c.planId, 0.5) } });
    expect(await changes(c.planId, "time")).toEqual(ids([c.brian, c.sam]));

    // Once the first one went, a later change is news again.
    await env.admin.sql`update public.notifications set state = 'sent', sent_at = now() where type = 'plan_changed' and payload ->> 'planId' = ${c.planId}`;
    await c.org.client.call("updatePlan", { params: { planId: c.planId }, body: { proposedWindow: await shifted(c.planId, 0.5) } });
    expect(await changes(c.planId, "time")).toEqual(ids([c.brian, c.brian, c.sam, c.sam]));

    // Saving the same window is not a change.
    await env.admin.sql`update public.notifications set state = 'sent', sent_at = now() where type = 'plan_changed' and payload ->> 'planId' = ${c.planId}`;
    await c.org.client.call("updatePlan", { params: { planId: c.planId }, body: { proposedWindow: await shifted(c.planId, 0) } });
    expect(await changes(c.planId, "time")).toHaveLength(4);
  });

  it("a member cannot change the time, and nobody is told", async () => {
    const c = await crew(env);
    await c.brian.client.call("setMyState", { params: { planId: c.planId }, body: { state: "in" } });
    await expectApiError(c.sam.client.call("updatePlan", { params: { planId: c.planId }, body: { proposedWindow: await shifted(c.planId, 1) } }), 403, "forbidden");
    expect(await changes(c.planId, "time")).toEqual([]);
  });
});

describe("T37: the note without spam", () => {
  it("many edits leave one unread \"Note changed\" each; reading it lets the next one in", async () => {
    const c = await crew(env);
    for (const who of [c.brian, c.sam]) await who.client.call("setMyState", { params: { planId: c.planId }, body: { state: "in" } });
    for (const who of [c.akinyi, c.musa]) await who.client.call("setMyState", { params: { planId: c.planId }, body: { state: "out" } });
    await c.org.client.call("pinPlanNote", { params: { planId: c.planId }, body: { text: "Bring cash for the parking." } });
    expect(await changes(c.planId, "note")).toEqual(ids([c.brian, c.sam]));
    for (const text of ["Parking is 200 bob.", "Parking is free after 6.", "Ignore that, it's 200."]) {
      await c.org.client.call("pinPlanNote", { params: { planId: c.planId }, body: { text } });
    }
    expect(await told(env, c.planId, "plan_note_updated")).toEqual(ids([c.brian, c.sam]));
    expect(await changes(c.planId, "note")).toEqual(ids([c.brian, c.sam]));

    // Brian reads his; the next edit reaches him again, not Sam (his is still unread).
    await env.admin.sql`update public.notifications set opened_at = now() where type = 'plan_note_updated' and user_id = ${c.brian.userId}`;
    await c.org.client.call("pinPlanNote", { params: { planId: c.planId }, body: { text: "See you at 8." } });
    expect(await told(env, c.planId, "plan_note_updated")).toEqual(ids([c.brian, c.brian, c.sam]));

    // Everyone reads the note on the plan; it is never in the push.
    const view = await c.sam.client.call("getPlan", { params: { planId: c.planId } });
    expect(view.plan.loop!.pinnedNote!.text).toBe("See you at 8.");
    const words = await env.admin.sql<{ content: unknown }[]>`select content from public.notifications where payload ->> 'planId' = ${c.planId}`;
    expect(JSON.stringify(words)).not.toContain("See you at 8");
  });

  it("a note over 280 characters is refused; a guest or member cannot pin one", async () => {
    const c = await crew(env);
    await expectApiError(c.org.client.call("pinPlanNote", { params: { planId: c.planId }, body: { text: "x".repeat(281) } }), 400, "bad_request");
    await expectApiError(c.brian.client.call("pinPlanNote", { params: { planId: c.planId }, body: { text: "Hi" } }), 403, "forbidden");
  });
});
