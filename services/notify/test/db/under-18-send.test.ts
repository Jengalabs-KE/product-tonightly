import { afterAll, describe, expect, it } from "vitest";
import { listActivity } from "../../src/api";
import { MockPush, MockWhatsApp } from "../../src/channels/mock";
import { DEFAULT_CONFIG } from "../../src/config";
import { Notifier } from "../../src/service";
import { zoned } from "../../src/time";
import { closeAll, owner, person, place, plan, rows, service, type Person } from "./world";

// Someone who says they are under 18 after an idea or alert was queued is not sent an 18+ place, and an
// older one leaves their Activity (pxanyage, decision 58). Nobody is asked: no answer holds nothing back.
const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, "Africa/Nairobi");
const say = (p: Person, v = true) => owner()`update public.users set said_under_18 = ${v} where id = ${p.id}`;
const queue = (p: Person, type: string, payload: Record<string, unknown>) =>
  owner()`insert into public.notifications (user_id, type, payload, created_at) values (${p.id}, ${type}, ${owner().json(payload as never)}, ${at("13:59")})`;

async function drained(p: Person) {
  const push = new MockPush();
  await new Notifier({ db: service(), push, whatsapp: new MockWhatsApp(), clock: () => at("14:00"), config: DEFAULT_CONFIG }).drain(100, { userId: p.id });
  return { sent: push.sent, row: (await rows(p.id))[0]! };
}
async function event(placeId: string | null, ageLimit: number | null = null): Promise<string> {
  const [e] = await owner()<{ id: string }[]>`
    insert into public.events (title, category, starts_at, ends_at, city_id, listing_status, label, place_id, status, age_limit, last_checked)
    select 'Salsa night', 'events', ${at("20:00", "2027-02-08")}, ${at("23:00", "2027-02-08")}, c.id, 'live', 'verified', ${placeId}, 'scheduled', ${ageLimit}, ${at("08:00")}
      from public.cities c where c.slug = 'nairobi' returning id`;
  return e!.id;
}

afterAll(closeAll);

describe("an 18+ place in a message queued before they said it", () => {
  it.each(["the place", "an event at the place", "an 18+ event anywhere"])("%s: held back for them, sent to someone who said nothing", async (what) => {
    const bar = await place("Hornbill Taproom", { ageLimit: 18 });
    const cafe = await place("Saffron Yard");
    const payload = what === "the place" ? { placeId: bar } : { eventId: await event(what.startsWith("an event") ? bar : cafe, what.startsWith("an 18+") ? 21 : null) };
    const type = what === "the place" ? "new_near_you" : "favourite_place_event";
    const said = await person("Tumaini");
    const quiet = await person("Amani");
    for (const p of [said, quiet]) await queue(p, type, payload);
    await say(said);
    const s = await drained(said);
    expect(s.sent).toEqual([]);
    expect(s.row).toMatchObject({ state: "suppressed", suppressionReason: "stale" });
    expect((await drained(quiet)).row.state).toBe("sent");
  });

  it("Thursday ideas keep the ones for everyone and drop the 18+ one; with none left, nothing goes", async () => {
    const bar = await place("Hornbill Taproom", { ageLimit: 18 });
    const cafe = await place("Saffron Yard");
    const idea = (id: string, title: string) => ({ kind: "place", id, title });
    const both = { ideas: [idea(bar, "Hornbill Taproom"), idea(cafe, "Saffron Yard")] };
    const said = await person("Tumaini");
    const quiet = await person("Amani");
    const only = await person("Zawadi");
    await queue(said, "thursday_plan", both);
    await queue(quiet, "thursday_plan", both);
    await queue(only, "thursday_plan", { ideas: [idea(bar, "Hornbill Taproom")] });
    await say(said);
    await say(only);
    const s = await drained(said);
    expect(s.row.state).toBe("sent");
    expect(JSON.stringify(s.row.content)).not.toContain("Hornbill");
    expect(JSON.stringify(s.row.content)).toContain("Saffron Yard");
    expect(JSON.stringify((await drained(quiet)).row.content)).toContain("Hornbill");
    expect((await drained(only)).sent).toEqual([]);
  });

  it("their own plan's news still comes, whatever place the plan is at", async () => {
    const said = await person("Tumaini");
    const p = await plan(await person("Amani"), { start: at("20:00", "2027-02-06"), members: [{ person: said }] });
    await owner()`update public.places set age_limit = 18 where id = ${p.placeId}`;
    await say(said);
    await queue(said, "plan_locked", { planId: p.id });
    expect((await drained(said)).row.state).toBe("sent");
  });
});

it("one already sent leaves their Activity when they say it, and comes back when they take it back", async () => {
  const me = await person("Tumaini");
  await queue(me, "new_near_you", { placeId: await place("Hornbill Taproom", { ageLimit: 18 }) });
  await drained(me);
  const seen = async () => (await listActivity(service(), me.id)).items.length;
  expect(await seen()).toBe(1);
  await say(me);
  expect(await seen()).toBe(0);
  await say(me, false);
  expect(await seen()).toBe(1);
});
