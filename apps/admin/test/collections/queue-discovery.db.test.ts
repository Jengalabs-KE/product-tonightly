import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ALERT_COLS, NIGHT_COLS } from "../../app/(console)/queue/discovery.ts";
import { Db } from "../db/harness.ts";

/** The queue's discovery panel reads two tables as the signed-in staff member; these are the reads it makes. */
const db = new Db();
beforeAll(async () => {
  await db.open();
  await db.q(
    `insert into public.discovery_alerts (key, severity, kind, message) values
       ('source_blocked:fixture:nairobi', 'critical', 'source_blocked', 'A fixture source is blocked'),
       ('run_over_budget:fixture', 'warn', 'run_over_budget', 'A fixture run went over budget')`,
  );
  await db.q(`update public.discovery_alerts set resolved_at = now() where key = 'run_over_budget:fixture'`);
  await db.q(
    `insert into public.discovery_nights (city, night, started_at, report) values ('nairobi', current_date, now(), '{"found": 12, "queued": 3}')`,
  );
});
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

describe("discovery panel reads", () => {
  it("a curator sees the open alerts and the night reports with the panel's own columns", async () => {
    const alerts = await db.asUser("curator", `select ${ALERT_COLS} from public.discovery_alerts where resolved_at is null`);
    expect(alerts.map((a) => a.key)).toEqual(["source_blocked:fixture:nairobi"]);
    const nights = await db.asUser("curator", `select ${NIGHT_COLS} from public.discovery_nights order by night desc limit 7`);
    expect(nights).toHaveLength(1);
    expect(nights[0]).toMatchObject({ city: "nairobi", report: { found: 12, queued: 3 } });
  });

  it("someone who is not staff, and a moderator, read nothing", async () => {
    for (const who of ["member", "moderator"] as const) {
      expect(await db.asUser(who, `select id from public.discovery_alerts`)).toHaveLength(0);
      expect(await db.asUser(who, `select id from public.discovery_nights`)).toHaveLength(0);
    }
  });
});
