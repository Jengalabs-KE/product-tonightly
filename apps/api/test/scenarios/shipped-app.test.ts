/**
 * The end of every walk in rows 1, 4, 5, 6 and 19 (T7, T8, T11) against the app as `buildApp`
 * serves it, with nothing mounted by hand. The other files in this folder mount the self-booking
 * routes themselves (driver.ts), so these gaps are recorded once, here.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { testEnv, type TestEnv } from "../helpers";
import { ApiWalk, crew, planStatus, scenarioEnv } from "./driver";

let shipped: TestEnv;
let mounted: TestEnv;
beforeAll(async () => {
  shipped = await testEnv();
  mounted = await scenarioEnv();
});
afterAll(async () => {
  await shipped.close();
  await mounted.close();
});

describe("the walks' last steps on the app as it is served", () => {
  let bookingStatus: number;
  let afterHere: string;
  let visits: number;

  beforeAll(async () => {
    const c = await crew(shipped);
    await c.org.client.call("updatePlan", { params: { planId: c.planId }, body: { lock: { pitchId: c.pitch(c.places[0]!), how: "pick" } } });
    const res = await c.org.raw("POST", `/plans/${c.planId}/bookings/self`, {
      route: "call", placeId: c.places[0]!, slot: c.day.proposedWindow.start, partySize: 5, saidYes: true,
    });
    bookingStatus = res.status;
    // "We're here" is served (night routes); it succeeds.
    const night = await c.brian.client.call("nightHere", { params: { planId: c.planId } });
    expect(night.here.map((h) => h.userId)).toEqual([c.brian.userId]);
    afterHere = await planStatus(shipped, c.planId);

    // The whole walk with the booking routes mounted, to see what the check-in writes.
    const m = await crew(mounted);
    const w = await ApiWalk.share(mounted, m);
    await m.org.client.call("updatePlan", { params: { planId: m.planId }, body: { lock: { pitchId: m.pitch(m.places[0]!), how: "pick" } } });
    w.cancel("K1", "K2");
    await w.step("T2");
    await w.bookAndGo();
    const [v] = await mounted.admin.sql<{ n: number }[]>`select count(*)::int as n from public.visits where plan_id = ${m.planId}`;
    visits = v!.n;
  });

  // Differs: T7 and T8. `buildApp` does not mount the self-booking routes (apps/api/src/app.ts), so the
  // organiser cannot record a booking: the call is 404. No Plan can reach 'booking' or 'booked'.
  it.fails("the organiser can record their own booking", () => {
    expect(bookingStatus).toBe(201);
  });

  // Differs: T11 "We're here" moves the plan to happened. The served route only marks the person as
  // here; the Plan stays 'locked', so no walk reaches an end state without the unmounted routes.
  it.fails("\"We're here\" moves the plan to happened", () => {
    expect(afterHere).toBe("happened");
  });

  // Differs: T11 "Writes a visits row for a signed-in member". The check-in writes none, so the night is not counted.
  it.fails("the check-in writes a visits row", () => {
    expect(visits).toBeGreaterThan(0);
  });
});
