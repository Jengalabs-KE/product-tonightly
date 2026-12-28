import { afterAll, describe, expect, it } from "vitest";
import { listActivity } from "../../src/api";
import { MockPush, MockWhatsApp } from "../../src/channels/mock";
import { DEFAULT_CONFIG } from "../../src/config";
import { Notifier } from "../../src/service";
import { zoned } from "../../src/time";
import { closeAll, owner, person, plan, rows, service, type Person } from "./world";

// No message about one person reaches the other across a block, whoever made it: not one queued before the block,
// and not in the Activity list afterwards. A message about the plan itself still comes, without the name.
const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, "Africa/Nairobi");
const queue = (p: Person, type: string, payload: Record<string, unknown>) =>
  owner()`insert into public.notifications (user_id, type, payload, created_at) values (${p.id}, ${type}, ${owner().json(payload as never)}, ${at("13:59")})`;
const block = (a: Person, b: Person) => owner()`insert into public.blocks (blocker_id, blocked_id) values (${a.id}, ${b.id})`;
const unblock = (a: Person, b: Person) => owner()`delete from public.blocks where blocker_id = ${a.id} and blocked_id = ${b.id}`;

async function drained(p: Person) {
  const push = new MockPush();
  await new Notifier({ db: service(), push, whatsapp: new MockWhatsApp(), clock: () => at("14:00"), config: DEFAULT_CONFIG }).drain(100, { userId: p.id });
  return { sent: push.sent, row: (await rows(p.id))[0]! };
}
const activity = async (p: Person) => JSON.stringify(await listActivity(service(), p.id, { limit: 30 }));

afterAll(closeAll);

describe.each(["the reader made the block", "the other person made it"])("%s", (whose) => {
  const across = (reader: Person, other: Person) => (whose === "the reader made the block" ? [reader, other] : [other, reader]) as [Person, Person];

  it("a request to join and an invitation queued before it are not sent", async () => {
    const reader = await person("Tumaini");
    const other = await person("Zawadi");
    const mine = await plan(reader, { start: at("20:00", "2027-02-06"), status: "voting", members: [{ person: other, approved: false }] });
    await queue(reader, "plan_join_request", { planId: mine.id, userId: other.id });
    await block(...across(reader, other));
    const a = await drained(reader);
    expect(a.sent).toEqual([]);
    expect(a.row).toMatchObject({ state: "suppressed", suppressionReason: "stale" });

    const guest = await person("Amani");
    const theirs = await plan(other, { start: at("20:00", "2027-02-06"), status: "voting", members: [{ person: guest, state: "invited" }] });
    await queue(guest, "plan_invite", { planId: theirs.id });
    await block(...across(guest, other));
    expect((await drained(guest)).sent).toEqual([]);
  });

  it("news of a plan still comes, without the organiser's name", async () => {
    const reader = await person("Tumaini");
    const quiet = await person("Amani");
    const org = await person("Zawadi");
    const p = await plan(org, { start: at("20:00", "2027-02-06"), status: "voting", members: [{ person: reader }, { person: quiet }] });
    for (const x of [reader, quiet]) await queue(x, "plan_restored", { planId: p.id });
    await block(...across(reader, org));
    const r = await drained(reader);
    expect(r.row.state).toBe("sent");
    expect(JSON.stringify(r.row.content)).toContain("The organiser");
    expect(JSON.stringify(r.row.content)).not.toContain("Zawadi");
    expect(JSON.stringify((await drained(quiet)).row.content)).toContain("Zawadi");
  });

  it("one already sent leaves the Activity list while the block stands", async () => {
    const reader = await person("Tumaini");
    const org = await person("Zawadi");
    const p = await plan(org, { start: at("20:00", "2027-02-06"), status: "voting", members: [{ person: reader }] });
    await queue(reader, "plan_restored", { planId: p.id });
    await drained(reader);
    expect(await activity(reader)).toContain("Zawadi");
    const [a, b] = across(reader, org);
    await block(a, b);
    expect(await activity(reader)).not.toContain("Zawadi");
    // Nor once they are called something else: the words were kept as they went out.
    await owner()`update public.users set first_name = 'Imani' where id = ${org.id}`;
    expect(await activity(reader)).not.toContain("Zawadi");
    await unblock(a, b);
    expect(await activity(reader)).toContain("Zawadi");
  });
});
