/**
 * Every place that can write a venue's booking requests "on", or change why they are off (the list in the module's
 * README). For each: the page says off before it, in the middle of it (its work is done and not saved yet), and after it.
 * The off stands, a START does not undo it, and no request goes. Then: a page's "on" against a STOP, and a check that the
 * list has every place. The terms count as final here only for the codes. The pretend host; all made up.
 */
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { VENUE_TERMS, VENUE_TERMS_VERSION } from "@tonightly/contracts";
import { enqueue } from "../../../worker/queue";
import { verifyClaim } from "../adapters";
import { api, saveFails, signIn, VENUE_NUMBER_ID, venueWithNumber, waEnv, waNumber, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv({ WA_DAILY_BUDGET_USD: "1000" });
  VENUE_TERMS.final = true;
});
afterAll(async () => {
  VENUE_TERMS.final = false;
  await e.close();
});
beforeEach(async () => {
  await e.admin.sql`delete from public.jobs where kind like 'whatsapp.%'`;
  await e.admin.sql`delete from public.rate_limits`;
  e.clock.set(new Date(`${new Date().toISOString().slice(0, 10)}T09:00:00Z`)); // noon
});

type Owner = Awaited<ReturnType<typeof signIn>>;
interface Venue { placeId: string; digits: string; owner: Owner; claimId: string; code: string }
type When = "before" | "in the middle" | "after";
const WHENS: When[] = ["before", "in the middle", "after"];

const path = (v: Venue) => `/venues/${v.placeId}/whatsapp`;
const off = async (v: Venue) => expect((await api(v.owner, "DELETE", path(v))).status).toBe(200);
const says = async (v: Venue) => (await api(v.owner, "GET", path(v))).json.whatsapp.state as string;
const row = async (v: Venue) => (await e.admin.sql<{ off: boolean; why: string | null }[]>`
  select opted_out_at is not null as off, off_reason as why from public.venue_messaging_optins where place_id = ${v.placeId}`)[0];
const holds = (v: Venue) => e.rt.gateway?.venueState(v.placeId)?.optedIn ?? false;
const put = async (v: Venue, digits = v.digits) => {
  const r = await api(v.owner, "PUT", path(v), { whatsappNumber: `+${digits}`, termsVersion: VENUE_TERMS_VERSION, agree: true, termsAccepted: true });
  expect(r.status).toBe(200);
  return r.json.whatsapp as { state: string; confirm: { code: string } | null };
};
/** It came in; nobody has handled it yet. */
const comesIn = async (digits: string, text: string, o: { people?: boolean; inMs?: number } = {}) => {
  e.inbound.useNumber(o.people ? e.wa.gateway.phoneNumberId : VENUE_NUMBER_ID);
  expect((await e.deliver(e.inbound.text(digits, text, new Date(Date.now() + (o.inMs ?? 0))))).status).toBe(200);
};
/** Some time goes by for the gateway: with a clock that stands still a second yes is the first one again, and hides a fault. */
const later = () => e.clock.set(new Date(e.clock.now().getTime() + 20_000));
const writes = async (digits: string, text: string, o: { people?: boolean; inMs?: number } = {}) => {
  later();
  await comesIn(digits, text, o);
  await e.drain();
};
const codeIs = (code: string) => `CLAIM ${code}`;
/** The page's own job comes late. */
const late = () => e.admin.sql`update public.jobs set run_at = now() + interval '1 hour' where payload ->> 'name' = 'venue_optin' and state = 'queued'`;
const due = async () => {
  later();
  await e.admin.sql`update public.jobs set run_at = now() where kind like 'whatsapp.%' and state = 'queued'`;
  await e.drain();
};

/** A venue whose owner asked for the claim. Its code has not come in yet. */
async function asked(whatsappBookings = true): Promise<Venue> {
  const { placeId, digits } = await venueWithNumber(e);
  const owner = await signIn(e);
  const c = await api(owner, "POST", "/venue-claims", { placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings });
  expect(c.status).toBe(201);
  return { placeId, digits, owner, claimId: c.json.claim.id, code: c.json.whatsappCode.code };
}
/** A venue that is on by its own code. */
async function on(): Promise<Venue> {
  const v = await asked();
  await writes(v.digits, codeIs(v.code));
  expect([await row(v), holds(v)]).toEqual([{ off: false, why: null }, true]);
  return v;
}
/** The venue changes hands: staff verify another claim. The new owner's page is asked from then on. */
async function newOwner(v: Venue): Promise<void> {
  const next = await signIn(e);
  const [c] = await e.admin.sql<{ id: string }[]>`
    insert into public.venue_claims (place_id, user_id, method, status, terms_version, channel, role)
    values (${v.placeId}, ${next.userId}, 'documents', 'pending', ${VENUE_TERMS_VERSION}, 'app', 'owner') returning id`;
  await e.deps.db.service(null, (tx) => verifyClaim(tx, c!.id, v.placeId, next.userId, "owner"));
  v.owner = next;
}

/** The next unit of the worker does its work; then, before it is saved, `meanwhile`. */
async function midway(run: () => Promise<unknown>, meanwhile: () => Promise<unknown>): Promise<void> {
  const rt = e.rt as unknown as { save: (...x: unknown[]) => Promise<void> };
  const save = rt.save;
  let was = false;
  rt.save = async (...x) => {
    rt.save = save;
    was = true;
    await meanwhile();
    await late();
    return save.apply(rt, x);
  };
  try {
    await run();
  } finally {
    rt.save = save;
  }
  expect(was).toBe(true);
}
/** The no at its moment, around the writer. */
async function around(when: When, no: () => Promise<unknown>, writer: () => Promise<unknown>): Promise<void> {
  later();
  if (when === "before") {
    await no();
    await late();
  }
  if (when === "in the middle") await midway(writer, no);
  else await writer();
  if (when === "after") {
    await no();
    await late();
  }
}

/** The organiser asks this venue for a table. How many messages reach its number? */
async function request(v: Venue, digits = v.digits): Promise<number> {
  const before = e.graph.to(digits).length;
  await e.rt.run((gw) => {
    const now = gw.ctx.clock.now();
    const slot = new Date(now.getTime() + 30 * 3_600_000);
    return gw.requestBooking({
      bookingId: randomUUID(), planId: randomUUID(), venueId: v.placeId, placeName: "Made-up Cafe", partySize: 3, slot, windowStart: slot, windowEnd: slot,
      guestFirstName: "Wanjiru", organiserRef: "demo", approvedAt: now,
    });
  });
  return e.graph.to(digits).length - before;
}

/** The off stands: at once, when its job has run, after a restart, and after a START of the venue's. */
async function stands(v: Venue, o: { digits?: string; why?: string } = {}): Promise<void> {
  const digits = o.digits ?? v.digits;
  const is = { off: true, why: o.why ?? "page" };
  expect([await row(v), ["off", "stopped"].includes(await says(v)), await request(v, digits)]).toEqual([is, true, 0]);
  await due();
  expect([await row(v), holds(v), await request(v, digits)]).toEqual([is, false, 0]);
  await e.restart();
  await writes(digits, "START", { inMs: 3000 });
  await due();
  expect([await row(v), holds(v), await says(v), await request(v, digits)]).toEqual([is, false, "off", 0]);
}
async function isOn(v: Venue, digits = v.digits): Promise<void> {
  expect([await row(v), await says(v), holds(v), await request(v, digits)]).toEqual([{ off: false, why: null }, "on", true, 1]);
}

describe("1. a code from the venue's number", () => {
  it("before: a booking-number code from before the off says nothing any more", async () => {
    const v = await on();
    await off(v);
    await e.drain();
    const digits = waNumber();
    const { confirm } = await put(v, digits);
    await off(v);
    await writes(digits, codeIs(confirm!.code));
    await stands(v);
  });
  it("in the middle: the first yes of a venue, which has no row yet", async () => {
    const v = await asked();
    await around("in the middle", () => off(v), () => writes(v.digits, codeIs(v.code)));
    await stands(v);
  });
  it("in the middle: a new number, for a venue that was off for long", async () => {
    const v = await on();
    await off(v);
    await e.drain();
    const digits = waNumber();
    const { confirm } = await put(v, digits);
    await around("in the middle", () => off(v), () => writes(digits, codeIs(confirm!.code)));
    await stands(v, { digits });
  });
  it("after", async () => {
    const v = await asked();
    await around("after", () => off(v), () => writes(v.digits, codeIs(v.code)));
    await stands(v);
  });
  it("a new code after the off is a new yes: requests go", async () => {
    const v = await on();
    await off(v);
    await e.drain();
    const digits = waNumber();
    const { confirm } = await put(v, digits);
    await writes(digits, codeIs(confirm!.code));
    await isOn(v, digits);
  });
  it("the page's off has begun and is not done when the code is saved: the save waits for it", async () => {
    const v = await asked();
    await e.deps.db.service(null, (tx) => verifyClaim(tx, v.claimId, v.placeId, v.owner.userId, "owner"));
    const digits = waNumber();
    const { confirm } = await put(v, digits); // no row yet: the off can only be seen by the code
    let free = () => {};
    let page: Promise<void> = Promise.resolve();
    await comesIn(digits, codeIs(confirm!.code));
    await midway(() => e.drain(), async () => {
      // The page's off ends with a line in the audit trail. It has to wait for that, with all else done.
      const waits = new Promise<void>((done) => (free = done));
      let locked = () => {};
      const has = new Promise<void>((done) => (locked = done));
      void e.admin.sql.begin(async (tx) => {
        await tx`lock table public.audit_log in share mode`;
        locked();
        await waits;
      });
      await has;
      page = off(v).then(() => {});
      await new Promise((r) => setTimeout(r, 300));
      setTimeout(free, 500);
    });
    await page;
    await stands(v, { digits });
  });
  it("the page's off and the code at one moment, many times: the off is never lost", async () => {
    for (let i = 0; i < 12; i++) {
      const v = await asked();
      // The claim is settled first, so that there is a page to say off on. Then the code of a new number, with no row yet.
      await e.deps.db.service(null, (tx) => verifyClaim(tx, v.claimId, v.placeId, v.owner.userId, "owner"));
      const digits = waNumber();
      const { confirm } = await put(v, digits);
      await comesIn(digits, codeIs(confirm!.code));
      await Promise.all([e.drain(), new Promise((r) => setTimeout(r, i * 3)).then(() => off(v))]);
      await e.drain();
      expect([await says(v), holds(v), (await row(v))?.off ?? true, await request(v, digits)]).toEqual(["off", false, true, 0]);
    }
  });
});

describe("2. a used code that is handled again within the hour", () => {
  for (const when of WHENS)
    it(`${when}: it gives no second yes`, async () => {
      const v = await on();
      await around(when, () => off(v), () => writes(v.digits, codeIs(v.code), { inMs: 2000 }));
      if (when === "before") {
        // Not for the gateway either, before the off's own job has run, and the answer promises nothing.
        expect(holds(v)).toBe(false);
        expect(e.lastTo(v.digits)?.text).not.toContain("will send booking requests");
      }
      await stands(v);
    });
  it("a booking-number code, the same", async () => {
    const v = await on();
    const digits = waNumber();
    const { confirm } = await put(v, digits);
    await writes(digits, codeIs(confirm!.code));
    await off(v);
    await writes(digits, codeIs(confirm!.code));
    await stands(v, { digits });
  });
  it("its first save failed, and the page said off before it was tried again", async () => {
    const v = await asked();
    await comesIn(v.digits, codeIs(v.code));
    await saveFails(e, () => e.drain().then(() => {}));
    await off(v); // there is no row yet
    await due();
    expect([await says(v), holds(v), await row(v), await request(v)]).toEqual(["off", false, undefined, 0]);
  });
  it("its first save failed, and nobody said off: the yes arrives", async () => {
    const v = await asked();
    await comesIn(v.digits, codeIs(v.code));
    await saveFails(e, () => e.drain().then(() => {}));
    await due();
    await isOn(v);
  });
  it("the venue changed hands since: the code of either owner gives no yes", async () => {
    const v = await on();
    await newOwner(v);
    await writes(v.digits, codeIs(v.code));
    await stands(v, { why: "handover" });
    // The new owner's own code was checked by a person, after it came in. It was off on the page for long before.
    const w = await on();
    await off(w);
    await e.drain();
    const next = await signIn(e);
    const c = await api(next, "POST", "/venue-claims", { placeId: w.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: true });
    await writes(w.digits, codeIs(c.json.whatsappCode.code), { inMs: 2000 }); // a message has whole seconds: not the second of the off
    expect(e.lastTo(w.digits)?.text).not.toContain("is confirmed");
    await e.deps.db.service(null, (tx) => verifyClaim(tx, c.json.claim.id, w.placeId, next.userId, "owner"));
    w.owner = next;
    await writes(w.digits, codeIs(c.json.whatsappCode.code), { inMs: 4000 });
    expect(holds(w)).toBe(false);
    expect(e.lastTo(w.digits)?.text).toContain("is confirmed");
    expect(e.lastTo(w.digits)?.text).not.toContain("will send booking requests");
    await stands(w, { why: "handover" });
  });
  it("nobody said off: the same answer again, and it stays on", async () => {
    const v = await on();
    await writes(v.digits, codeIs(v.code));
    await isOn(v);
  });
});

describe("3. a START of the venue's, after its STOP", () => {
  for (const when of WHENS)
    it(when, async () => {
      const v = await on();
      await writes(v.digits, "STOP");
      expect(await row(v)).toEqual({ off: true, why: "stop" });
      await around(when, () => off(v), () => writes(v.digits, "START", { inMs: 1000 }));
      await stands(v);
    });
  it("with no off on the page it turns requests on", async () => {
    const v = await on();
    await writes(v.digits, "STOP");
    await writes(v.digits, "START", { inMs: 1000 });
    await isOn(v);
  });
});

describe("4. the page's or staff's own yes, when the worker carries it out", () => {
  const again = async () => {
    const v = await on();
    await off(v);
    await e.drain();
    expect((await put(v)).state).toBe("on");
    return v;
  };
  for (const when of WHENS)
    it(when, async () => {
      const v = await again();
      await around(when, () => off(v), when === "before" ? due : () => e.drain());
      await stands(v);
    });
  it("between its turn and its first look at the row: the gateway does not take it for on, not for a moment", async () => {
    const v = await again();
    const acquire = e.rt.lease.acquire.bind(e.rt.lease);
    e.rt.lease.acquire = async () => {
      const got = await acquire();
      if (e.rt.lease.acquire !== acquire) e.rt.lease.acquire = acquire;
      await off(v);
      await late();
      return got;
    };
    await e.waWorker.tick(1);
    expect(holds(v)).toBe(false);
    await stands(v);
  });
  it("a yes that staff wrote down, the same in the middle", async () => {
    const v = await on();
    await e.admin.sql`update public.venue_messaging_optins set how = 'recorded_call', evidence_ref = 'demo-call', opted_in_at = now() where place_id = ${v.placeId}`;
    await e.deps.db.service(null, (tx) => enqueue(tx, "whatsapp.command", { name: "venue_optin", placeId: v.placeId }, { maxAttempts: 6 }));
    await around("in the middle", () => off(v), () => e.drain());
    await stands(v);
  });
});

describe("5. the same yes, carried out because the venue writes first", () => {
  for (const when of WHENS)
    it(when, async () => {
      const v = await on();
      await off(v);
      await e.drain();
      await put(v);
      await late();
      await around(when, () => off(v), () => writes(v.digits, "good evening"));
      await stands(v);
    });
});

describe("6. the page's and staff's own buttons, which write the row themselves", () => {
  const staff = async (v: Venue, how: string, body: object) => {
    const s = await signIn(e);
    await e.admin.sql`insert into public.staff_roles (user_id, role) values (${s.userId}, 'ops') on conflict do nothing`;
    expect((await api(s, "POST", `/staff/venues/${v.placeId}/whatsapp${how}`, body)).status).toBe(200);
  };
  const YES = { "the page": (v: Venue) => put(v), staff: (v: Venue) => staff(v, "", { whatsappNumber: `+${v.digits}`, how: "recorded_call", evidenceRef: "demo-call" }) };
  for (const [who, yes] of Object.entries(YES)) {
    it(`${who} says on after the off: a new yes, and requests go`, async () => {
      const v = await on();
      await off(v);
      await yes(v);
      await e.drain();
      await isOn(v);
    });
    it(`${who} says on, then the page says off`, async () => {
      const v = await on();
      await yes(v);
      await off(v);
      await stands(v);
    });
    it(`${who} says on and the page says off at one moment: the last one saved counts, for the gateway too`, async () => {
      const v = await on();
      await Promise.all([yes(v), off(v)]);
      await e.drain();
      if ((await row(v))!.off) await stands(v);
      else await isOn(v);
    });
  }
  for (const when of WHENS)
    it(`staff pause and resume, the off ${when}: resuming turns nothing on`, async () => {
      const v = await on();
      await staff(v, "/pause", { paused: true });
      await e.drain();
      await around(when, () => off(v), async () => {
        await staff(v, "/pause", { paused: false });
        await due();
      });
      await stands(v);
    });
});

describe("7. a STOP, which writes why requests are off", () => {
  const STOPS = {
    "to our venue number": (v: Venue) => writes(v.digits, "STOP"),
    "to our people number": (v: Venue) => writes(v.digits, "STOP", { people: true }),
    "tapped": (v: Venue) => e.tapTemplate(v.digits, "v1:stop", undefined),
    "whose words are gone": async (v: Venue) => {
      await comesIn(v.digits, "STOP");
      await e.admin.sql`update public.whatsapp_inbound set sealed = null where handled_at is null`;
      await e.drain();
    },
  };
  for (const [how, stop] of Object.entries(STOPS)) {
    for (const when of WHENS)
      it(`${how}, the off ${when}: the page's word stays`, async () => {
        const v = await on();
        await around(when, () => off(v), () => stop(v));
        await stands(v);
      });
    it(`${how}, a change of owner in the middle: that word stays`, async () => {
      const v = await on();
      await around("in the middle", () => newOwner(v), () => stop(v));
      await stands(v, { why: "handover" });
    });
  }
  it("two venues on the number, the off of the one that does not speak for it, in the middle", async () => {
    const [v, w] = [await on(), await on()];
    // Both on one number: w moves to the number of v, and speaks for it from then on.
    const { confirm } = await put(w, v.digits);
    await writes(v.digits, codeIs(confirm!.code));
    w.digits = v.digits;
    await around("in the middle", () => off(v), () => writes(v.digits, "STOP"));
    expect([await row(v), await row(w)]).toEqual([{ off: true, why: "page" }, { off: true, why: "stop" }]);
    await writes(v.digits, "START", { inMs: 2000 });
    await due();
    expect([await row(v), holds(v), await request(v)]).toEqual([{ off: true, why: "page" }, false, 0]);
    // The other one is not turned off by it for good: its page turns it on.
    await put(w);
    await e.drain();
    await isOn(w);
    expect(await row(v)).toEqual({ off: true, why: "page" });
  });
});

describe("8. a yes for a number that sent STOP: kept as stopped, so that its START turns requests on", () => {
  /** The venue is off on its page, and a new number, which sent STOP, is to confirm. */
  const toStopped = async () => {
    const v = await on();
    await off(v);
    await e.drain();
    const digits = waNumber();
    await writes(digits, "STOP");
    const { confirm } = await put(v, digits);
    return { v, digits, code: codeIs(confirm!.code) };
  };
  for (const when of ["in the middle", "after"] as const)
    it(`by a code, the off ${when}: a START does not turn it on`, async () => {
      const { v, digits, code } = await toStopped();
      await around(when, () => off(v), () => writes(digits, code));
      await stands(v, { digits });
    });
  it("by a code, the off before: it says nothing any more", async () => {
    const { v, digits, code } = await toStopped();
    await around("before", () => off(v), () => writes(digits, code));
    await stands(v);
  });
  it("by a code, and no off: its START turns requests on", async () => {
    const { v, digits, code } = await toStopped();
    await writes(digits, code);
    expect(await row(v)).toEqual({ off: true, why: "stop" });
    await writes(digits, "START", { inMs: 2000 });
    await isOn(v, digits);
  });
  /** The page says on in the very moment a STOP is being handled. */
  const onOverStop = async () => {
    const v = await on();
    await off(v);
    await e.drain();
    await midway(() => writes(v.digits, "STOP"), () => put(v));
    return v;
  };
  for (const when of WHENS)
    it(`by the page, the off ${when}`, async () => {
      const v = await onOverStop();
      await around(when, () => off(v), due);
      await stands(v);
    });
});

describe("9. a change of owner, which writes why requests are off", () => {
  it("before it off on the page, and after: only the page turns it on", async () => {
    for (const order of [[off, newOwner], [newOwner, off]] as const) {
      const v = await on();
      for (const no of order) await no(v);
      await stands(v, { why: order[0] === off ? "handover" : "page" });
    }
  });
  for (const [what, writer] of [
    ["a START", async (v: Venue) => writes(v.digits, "START", { inMs: 1000 })],
    ["its code", async (v: Venue) => writes(v.digits, codeIs(v.code))],
    ["the page's yes, carried out", async (v: Venue) => {
      await put(v);
      await e.drain();
    }],
  ] as const)
    it(`in the middle of ${what}: it stands`, async () => {
      const v = await on();
      if (what === "a START") await writes(v.digits, "STOP");
      if (what.startsWith("the page")) {
        await off(v);
        await e.drain();
      }
      await around("in the middle", () => newOwner(v), () => writer(v));
      await stands(v, { why: "handover" });
    });
  it("in the middle of the first yes, of a venue that has no row yet", async () => {
    const v = await asked(false);
    await writes(v.digits, codeIs(v.code));
    const digits = waNumber();
    const { confirm } = await put(v, digits);
    await around("in the middle", () => newOwner(v), () => writes(digits, codeIs(confirm!.code)));
    await stands(v, { digits });
  });
});

describe("a page's yes and a STOP: requests are on only after the venue's own START, and a page never says on in vain", () => {
  const POINTS = ["never", "after the page's yes", "after the STOP", "after the START"] as const;
  for (const people of [false, true])
    for (const start of ["none", "to our people number", "to our venue number"] as const)
      it(`STOP to our ${people ? "people" : "venue"} number, START ${start}: whenever the page's job runs, and the worker starts anew`, async () => {
        const wrong: string[] = [];
        for (const job of POINTS) for (const anew of POINTS) {
          const v = await on();
          await off(v);
          await e.drain();
          await put(v);
          await late();
          const at = async (p: (typeof POINTS)[number]) => {
            if (anew === p) await e.restart();
            if (job === p) await due();
          };
          await at("after the page's yes");
          await writes(v.digits, "STOP", { people });
          await at("after the STOP");
          if (start !== "none") await writes(v.digits, "START", { people: start === "to our people number", inMs: 2000 });
          await at("after the START");
          await due();
          const got = [await says(v), await request(v), holds(v)];
          const want = start === "none" ? ["stopped", 0, false] : start === "to our people number" ? ["off", 0, false] : ["on", 1, true];
          if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`job ${job}, anew ${anew}: ${JSON.stringify(got)}`);
        }
        expect(wrong).toEqual([]);
      }, 60_000);
  it("no STOP, and the worker starts anew before the page's yes is carried out: requests go", async () => {
    const v = await on();
    await off(v);
    await e.drain();
    await put(v);
    await e.restart();
    await e.drain();
    await isOn(v);
  });
});

describe("the list is whole", () => {
  const root = join(import.meta.dirname, "../../../../../..");
  const files = (dir: string): string[] => readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && /\.(ts|mjs)$/.test(f.name) && !/\.test\.ts$|\.d\.ts$/.test(f.name))
    .map((f) => join(f.parentPath, f.name).slice(root.length + 1)).filter((f) => !/node_modules|\/dist\/|\/test\//.test(f));
  const found = (dirs: string[], what: RegExp) => {
    const n: Record<string, number> = {};
    for (const f of dirs.flatMap(files)) {
      const hits = [...readFileSync(join(root, f), "utf8").matchAll(what)].length;
      if (hits) n[f.split("/").slice(-2).join("/")] = hits;
    }
    return n;
  };
  it("nobody else writes the table: a new place needs a line in the list, and its test", () => {
    // whatsapp/routes: the page's off, the page's yes, staff's yes, staff's pause. adapters: a change of owner. persist: the gateway's save.
    expect(found(["apps/api/src", "services/whatsapp/src", "services/agents/src", "services/notify/src"], /(insert into|update|delete from) public\.venue_messaging_optins/g))
      .toEqual({ "whatsapp/routes.ts": 4, "whatsapp/adapters.ts": 1, "whatsapp/persist.ts": 2 });
  });
  it("nor changes what the gateway saves", () => {
    // flows/venue: yes, kept as stopped, STOP, who speaks for the number, the page's word, a later STOP, off. gateway: the pause.
    expect(found(["services/whatsapp/src", "apps/api/src"], /venues\.upsert\(/g)).toEqual({ "flows/venue.ts": 7, "src/gateway.ts": 1 });
    // A yes comes from a code, a START, and the row (jobs.ts); the rest are the way through, and the stand-alone server and its demo, which have no page.
    expect(found(["services/whatsapp/src", "apps/api/src"], /\bregisterVenueOptIn\((?!ctx: |input: )/g))
      .toEqual({ "flows/venue.ts": 1, "src/gateway.ts": 2, "server/http.ts": 1, "sim/scenario.ts": 1, "whatsapp/jobs.ts": 1 });
  });
});
