/**
 * The API driver for the G10 plan walks (`tests/scenarios`, plan/12 section 4), rows 1, 4, 5, 6
 * and 19: the same walk (`harness/walk.ts`, the transition table of plan/12 1.3), taken against the
 * real plan API on a made-up crew and a controlled clock.
 *
 * After every step the driver checks two things against the walk: the Plan's status in the database,
 * and the timers still pending there (name and time). So `end()` is G10's pass line on a real Plan:
 * an end state, and no timer left pending.
 *
 * The clock. The API reads time from Postgres (`now()`) and from `Date.now()`, and neither is faked.
 * Instead, moving the clock forward moves everything stored about this one Plan back by the same
 * amount: its times, its timers, its picks and its bookings. The cutoff the API worked out at share
 * is kept as it is (as if the organiser had set it), so it is not worked out again from moved times.
 * "Virtual time" below is stored time plus everything moved so far.
 *
 * Not moved by the clock: notifications, plan messages, plan results, time slots and their answers,
 * and booking times such as when a booking was confirmed. Moving the clock also marks the cutoff as
 * the organiser's own (`custom_deadline`) for the rest of the walk. A rule that reads one of these
 * times (K14, "confirmed by their own tap in the last 3 hours") must not trust them after a move.
 *
 * Shapes. `crew({ shape })` makes shape B (`pick_time`: one place, three slots) or C (`pick_both`:
 * places and three slots); both are the open vote. The walk takes the same shape.
 *
 * Booking. The self-booking routes (T7, T8, T11) are not mounted by `buildApp` yet, so
 * `scenarioEnv` mounts them the way their own contract tests do. `shipped-app.test.ts` records
 * that gap.
 *
 * Every name and place here is made up.
 */
import { expect } from "vitest";
import { PlanWalk, type TName } from "../../../../tests/scenarios/harness/walk";
import { mountSelfBookings } from "../../src/modules/bookings/self";
import { TIMER_JOBS } from "../../src/worker/handlers";
import { seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

export const MIN = 60_000;
export const HOUR = 60 * MIN;

export type Who = Awaited<ReturnType<typeof signIn>>;
type PlanState = PlanWalk["state"];

/** A test app with the self-booking routes mounted (see the file's header). */
export async function scenarioEnv(): Promise<TestEnv> {
  const env = await testEnv();
  mountSelfBookings(env.app, env.deps);
  return env;
}

export interface PlaceSpec {
  name: string;
  priceMinor?: number;
  bookingMethod?: "whatsapp" | "partner" | "call" | "walk_in";
  lat?: number;
  lng?: number;
}

export const KITO: PlaceSpec = { name: "Kito Grill" };
export const BAOBAB: PlaceSpec = { name: "Baobab Terrace" };
export const JACARANDA: PlaceSpec = { name: "Jacaranda Kitchen" };

/**
 * Made-up places. Unless a spec says otherwise they are alike: same price, same spot, same way to
 * book. Their opening hours are unknown: moving the clock moves the stored table time to another
 * time of day, and opening hours would then decide a walk by the hour the tests are run.
 */
export async function places(env: TestEnv, specs: PlaceSpec[]): Promise<string[]> {
  const ids = await seedPlaces(env, specs.length);
  for (const [i, s] of specs.entries()) {
    await env.admin.sql`
      update public.places set name = ${s.name}, price_per_head_minor = ${s.priceMinor ?? 150_000},
             booking_method = ${s.bookingMethod ?? "whatsapp"}, hours = null,
             location = extensions.st_setsrid(extensions.st_makepoint(${s.lng ?? 36.8}, ${s.lat ?? -1.29}), 4326)::extensions.geography
       where id = ${ids[i]!}`;
  }
  return ids;
}

export async function person(env: TestEnv, firstName: string): Promise<Who> {
  const who = await signIn(env);
  await env.admin.sql`update public.users set first_name = ${firstName} where id = ${who.userId}`;
  return who;
}

/** A table at 20:00 in Nairobi, three days ahead: always "an evening plan made a day or more ahead" (K1). */
export function tableDay(): { planDate: string; proposedWindow: { start: string; end: string } } {
  const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  return { planDate: day, proposedWindow: { start: `${day}T17:00:00.000Z`, end: `${day}T20:00:00.000Z` } };
}

export interface Crew {
  org: Who;
  brian: Who;
  sam: Who;
  akinyi: Who;
  musa: Who;
  all: Who[];
  friends: Who[];
  planId: string;
  /** Place ids, in the order the organiser offered them. */
  places: string[];
  /** The pitch id of a place. */
  pitch(placeId: string): string;
  /** "I'm in, B works" (Simple mode) or a vote (open vote). */
  say(who: Who, placeId: string, value?: "in" | "maybe" | "pass"): Promise<void>;
  day: ReturnType<typeof tableDay>;
  /** The Plan's shape: A `pick_place` (default), B `pick_time` or C `pick_both`. */
  shape: PlanShape;
  /** The time slots (shapes B and C), by position, earliest first. Empty on shape A. */
  slots: { id: string; startsAt: string }[];
  /** "This time works" on a slot (shapes B and C), by its index in `slots`. */
  works(who: Who, slotIndex: number): Promise<void>;
}

export type PlanShape = "pick_place" | "pick_time" | "pick_both";

/** Three slots inside the table window of `tableDay`, in the order offered (UTC). */
export function slotTimes(day = tableDay()): string[] {
  return ["17:30", "18:15", "19:00"].map((t) => `${day.planDate}T${t}:00.000Z`);
}

/**
 * Wanjiru's five friends: she makes the Plan, the other four join by the link. Shapes B and C
 * (`shape`) run under "More options" only, so they are always the open vote; B has one place.
 */
export async function crew(
  env: TestEnv,
  opts: { places?: PlaceSpec[]; mode?: "simple" | "open"; shape?: PlanShape } = {},
): Promise<Crew> {
  const shape: PlanShape = opts.shape ?? "pick_place";
  const mode = shape === "pick_place" ? opts.mode : "open";
  const ids = await places(env, opts.places ?? (shape === "pick_time" ? [KITO] : [KITO, BAOBAB, JACARANDA]));
  const org = await person(env, "Wanjiru");
  const friends: Who[] = [];
  for (const name of ["Brian", "Sam", "Akinyi", "Musa"]) friends.push(await person(env, name));
  const day = tableDay();
  const { plan } = await org.client.call("createPlan", {
    body: {
      occasion: "dinner", ...day, preset: "simple", ...(mode ? { mode } : {}), options: ids,
      ...(shape === "pick_place" ? {} : { shape, slots: slotTimes(day) }),
    },
  });
  for (const f of friends) await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const pitch = (placeId: string) => pitches.find((p) => p.placeId === placeId)!.id;
  const [brian, sam, akinyi, musa] = friends as [Who, Who, Who, Who];
  const slots = plan.loop?.slots ?? (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.slots;
  return {
    org, brian, sam, akinyi, musa, friends, all: [org, ...friends], planId: plan.id, places: ids, pitch, day, shape, slots,
    async say(who, placeId, value = "in") {
      await who.client.call("castVote", { params: { planId: plan.id, pitchId: pitch(placeId) }, body: { value } });
    },
    // The API has no route for a slot answer yet, so the answer is written as the member's own row.
    async works(who, slotIndex) {
      await env.admin.sql`
        insert into public.plan_slot_answers (slot_id, plan_id, user_id, works)
        values (${slots[slotIndex]!.id}, ${plan.id}, ${who.userId}, true)
        on conflict (slot_id, user_id) where user_id is not null do update set works = true`;
    },
  };
}

/** The user ids that hold a message of one type about this Plan, one per message, sorted. */
export async function told(env: TestEnv, planId: string, type: string): Promise<string[]> {
  const rows = await env.admin.sql<{ userId: string }[]>`
    select user_id from public.notifications where type = ${type} and payload ->> 'planId' = ${planId}`;
  return rows.map((r) => r.userId).sort();
}

export const ids = (who: Who[]) => who.map((w) => w.userId).sort();

export async function lockPrompts(env: TestEnv, planId: string) {
  return env.admin.sql<{ userId: string; payload: { prompt: string; pitchId: string | null } }[]>`
    select user_id, payload from public.notifications where type = 'plan_lock_prompt' and payload ->> 'planId' = ${planId}
     order by created_at`;
}

export async function planStatus(env: TestEnv, planId: string): Promise<string> {
  const [p] = await env.admin.sql<{ status: string }[]>`select status from public.plans where id = ${planId}`;
  return p!.status;
}

const walkState = (status: string): PlanState => (status === "gathering" || status === "voting" ? "open" : (status as PlanState));

const TIMER_NAMES: Record<string, string> = {
  plan_deadline: "K1", plan_lock_confirm: "K2", walkin_offer: "K13", plan_expire: "K22", booking_selfcheck: "K12",
};

/** The steps of the 1.3 table that lock the Plan: the API sets the night timers, K13 and K22, then. */
const LOCKING: TName[] = ["T2", "T3", "T4", "T5"];

async function raw<T>(who: Who, method: string, path: string, status: number, body?: unknown): Promise<T> {
  const res = await who.raw(method, path, body);
  const text = await res.text();
  if (res.status !== status) throw new Error(`${method} ${path}: expected ${status}, got ${res.status} ${text}`);
  return JSON.parse(text) as T;
}

export interface BookingReply {
  booking: { id: string; state: string; label: string };
}

export class ApiWalk {
  private shifted = 0;
  private readonly armed = new Map<string, number>();
  bookingId = "";

  private constructor(
    readonly env: TestEnv,
    readonly c: Crew,
    readonly walk: PlanWalk,
  ) {}

  /** T1 as the API did it: the Plan is shared, with the K1 and K2 timers it set. */
  static async share(env: TestEnv, c: Crew): Promise<ApiWalk> {
    const [p] = await env.admin.sql<{ created: Date }[]>`select created_at as created from public.plans where id = ${c.planId}`;
    const w = new ApiWalk(env, c, new PlanWalk(c.shape, p!.created.getTime()).go("T1"));
    await w.arm("K1", "K2");
    await w.check();
    return w;
  }

  private async dbNow(): Promise<number> {
    const [r] = await this.env.admin.sql<{ now: number }[]>`select (extract(epoch from now()) * 1000)::float8 as now`;
    return r!.now;
  }

  async now(): Promise<number> {
    return (await this.dbNow()) + this.shifted;
  }

  /** The table time as stored now (what the API reads). */
  async storedTableTime(): Promise<Date> {
    const [p] = await this.env.admin.sql<{ at: Date }[]>`
      select lower(coalesce(agreed_window, proposed_window)) as at from public.plans where id = ${this.c.planId}`;
    return p!.at;
  }

  async tableTime(): Promise<number> {
    return (await this.storedTableTime()).getTime() + this.shifted;
  }

  /** The Plan's pending timers (its bookings' included), by K number, in virtual time. */
  async timers(): Promise<Map<string, number>> {
    const rows = await this.env.admin.sql<{ kind: string; due: Date }[]>`
      select kind, due_at as due from public.job_timers
       where fired_at is null and (target_id = ${this.c.planId}
             or target_id in (select id from public.bookings where plan_id = ${this.c.planId}))
       order by due_at`;
    const out = new Map<string, number>();
    for (const r of rows) {
      const name = TIMER_NAMES[r.kind] ?? r.kind;
      out.set(out.has(name) ? `${name}-second` : name, r.due.getTime() + this.shifted);
    }
    return out;
  }

  /** The walk arms the timers the API set. Fails if the API did not set one. */
  async arm(...names: string[]): Promise<void> {
    const timers = await this.timers();
    for (const name of names) {
      const due = timers.get(name);
      expect(due, `the API has a pending ${name} timer`).toBeDefined();
      this.walk.arm(name, due!);
      this.armed.set(name, due!);
    }
  }

  /** The walk no longer needs these timers; `check` then requires the API to have stopped them too. */
  cancel(...names: string[]): void {
    for (const name of names) {
      this.walk.cancel(name);
      this.armed.delete(name);
    }
  }

  /** The Plan in the database agrees with the walk: same state, same pending timers at the same times. */
  async check(): Promise<void> {
    expect(walkState(await planStatus(this.env, this.c.planId)), "plan state").toBe(this.walk.state);
    const timers = await this.timers();
    expect([...timers.keys()].sort(), "pending timers").toEqual(this.walk.pendingTimers());
    for (const [name, due] of timers) expect(Math.abs(due - this.armed.get(name)!), `${name} time`).toBeLessThan(1000);
  }

  /** Moves the clock forward to virtual time `t` by moving this Plan's stored times back. */
  async advanceTo(t: number): Promise<void> {
    const by = t - (await this.now());
    if (by <= 0) return;
    const sql = this.env.admin.sql;
    const id = this.c.planId;
    const secs = by / 1000;
    const gap = sql`make_interval(secs => ${secs}::float8)`;
    await sql`
      update public.plans set
        created_at = created_at - ${gap}, deadline = deadline - ${gap}, rsvp_by = rsvp_by - ${gap},
        proposed_window = tstzrange(lower(proposed_window) - ${gap}, upper(proposed_window) - ${gap}, '[)'),
        agreed_window = case when agreed_window is null then null
                             else tstzrange(lower(agreed_window) - ${gap}, upper(agreed_window) - ${gap}, '[)') end,
        settings = case when deadline is null then settings else settings || '{"custom_deadline": true}'::jsonb end
       where id = ${id}`;
    await sql`update public.job_timers set due_at = due_at - ${gap}
               where fired_at is null and (target_id = ${id} or target_id in (select id from public.bookings where plan_id = ${id}))`;
    await sql`update public.votes set cast_at = cast_at - ${gap} where plan_id = ${id}`;
    await sql`update public.pitches set created_at = created_at - ${gap} where plan_id = ${id}`;
    await sql`update public.plan_members set created_at = created_at - ${gap} where plan_id = ${id}`;
    await sql`update public.bookings set requested_slot = requested_slot - ${gap}, confirmed_slot = confirmed_slot - ${gap}
               where plan_id = ${id}`;
    this.shifted += by;
  }

  /** Moves the clock to a pending timer, lets the worker run, and fires it on the walk. */
  async fire(name: string): Promise<void> {
    const due = (await this.timers()).get(name);
    expect(due, `the API has a pending ${name} timer`).toBeDefined();
    await this.advanceTo(due! + 1000);
    await this.tickUntilQuiet(name);
    this.walk.fire(name);
    this.armed.delete(name);
  }

  /** This Plan's timers that are due and not yet fired, plus its queued jobs that are due. Read only. */
  private async waiting(): Promise<{ timers: string[]; jobs: number }> {
    const sql = this.env.admin.sql;
    const id = this.c.planId;
    const kinds = Object.keys(TIMER_JOBS);
    const timers = await sql<{ kind: string }[]>`
      select kind from public.job_timers
       where fired_at is null and due_at <= now() and kind = any(${kinds})
         and (target_id = ${id} or target_id in (select id from public.bookings where plan_id = ${id}))`;
    const [j] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.jobs
       where state = 'queued' and run_at <= now()
         and (payload ->> 'planId' = ${id}
              or payload ->> 'planId' in (select id::text from public.bookings where plan_id = ${id}))`;
    return { timers: timers.map((t) => TIMER_NAMES[t.kind] ?? t.kind), jobs: j!.n };
  }

  /**
   * Runs the worker until this Plan's due timers are all fired and none of its jobs is queued and due.
   * One tick takes only the oldest 100 timers and 50 jobs (`worker.ts`), so rows other walks left
   * behind can come first. The passes are capped: what is due now needs at most one pass per 100
   * timers, one per 50 jobs (the timers' own jobs included), and two spare. Only the worker runs; no
   * other Plan's row is changed here.
   */
  private async tickUntilQuiet(name: string): Promise<void> {
    const sql = this.env.admin.sql;
    const kinds = Object.keys(TIMER_JOBS);
    const [t] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.job_timers where fired_at is null and due_at <= now() and kind = any(${kinds})`;
    const [j] = await sql<{ n: number }[]>`select count(*)::int as n from public.jobs where state = 'queued' and run_at <= now()`;
    const cap = Math.ceil(t!.n / 100) + Math.ceil((j!.n + t!.n) / 50) + 2;
    let left = { timers: [] as string[], jobs: 0 };
    for (let i = 0; i < cap; i++) {
      await this.env.worker.tick();
      left = await this.waiting();
      if (!left.timers.length && !left.jobs) return;
    }
    throw new Error(
      `timer ${name} of plan ${this.c.planId} did not run in ${cap} worker passes: ` +
        `${left.timers.length} of its timers still due (${left.timers.join(", ") || "none"}), ${left.jobs} of its jobs still queued`,
    );
  }

  /** The walk takes one step of the 1.3 table (after the API did it), then the two are compared. */
  async step(t: TName, to?: PlanState): Promise<void> {
    this.walk.to(Math.max(await this.now(), this.walk.now()));
    this.walk.go(t, to);
    if (LOCKING.includes(t)) await this.armNight();
    await this.check();
  }

  /** K13 and K22 at the API's own due times, which must be the 1.6 values for a lock made early. */
  private async armNight(): Promise<void> {
    await this.arm("K13", "K22");
    const table = await this.tableTime();
    expect(Math.abs(this.armed.get("K13")! - (table - 2 * HOUR)), "K13 is 2 hours before the table").toBeLessThan(1000);
    expect(Math.abs(this.armed.get("K22")! - (table + 48 * HOUR)), "K22 is 48 hours after the table").toBeLessThan(1000);
  }

  /** Notifications about this Plan, of one type or all of them. */
  private async notes(type: string | null = null): Promise<number> {
    const [r] = await this.env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.notifications
       where payload ->> 'planId' = ${this.c.planId} and (${type}::text is null or type = ${type})`;
    return r!.n;
  }

  /** What the last job of this kind for this Plan said it did. */
  private async jobResult(kind: string): Promise<Record<string, unknown> | undefined> {
    const [r] = await this.env.admin.sql<{ result: Record<string, unknown> }[]>`
      select result from public.jobs where kind = ${kind} and payload ->> 'planId' = ${this.c.planId} order by id desc limit 1`;
    return r?.result;
  }

  /** T7, the organiser's own call to the decided place; they have not said yes yet. K12 is set. */
  async book(): Promise<void> {
    const [p] = await this.env.admin.sql<{ placeId: string }[]>`
      select x.place_id from public.plans p join public.pitches x on x.id = p.decided_pitch_id where p.id = ${this.c.planId}`;
    const r = await raw<BookingReply>(this.c.org, "POST", `/plans/${this.c.planId}/bookings/self`, 201,
      { route: "call", placeId: p!.placeId, slot: (await this.storedTableTime()).toISOString(), partySize: this.c.all.length });
    expect(r.booking.state).toBe("handed_off");
    this.bookingId = r.booking.id;
    await this.arm("K12", "K12-second");
    await this.step("T7");
  }

  /** T8, "They said yes". */
  async saidYes(): Promise<void> {
    const r = await raw<BookingReply>(this.c.org, "POST", `/plans/${this.c.planId}/bookings/${this.bookingId}/answer`, 200,
      { answer: "yes" });
    expect(r.booking).toMatchObject({ state: "confirmed", label: "Confirmed by you" });
    this.cancel("K12", "K12-second");
    await this.step("T8");
  }

  /** T11, "We're here" at the table time, tapped by a friend. K13 comes due on the way. */
  async weAreHere(by: Who): Promise<void> {
    // K13 offers walk-ins only from `locked` or `booking`: with a table booked it does nothing.
    expect(this.walk.state).toBe("booked");
    await this.fire("K13");
    expect(await this.jobResult("plan.walkin_offer")).toMatchObject({ action: "not_applicable", status: "booked" });
    expect(await this.notes("plan_walkin_offer")).toBe(0);
    await this.check();
    await this.advanceTo(await this.tableTime());
    const r = await raw<BookingReply>(by, "POST", `/plans/${this.c.planId}/bookings/${this.bookingId}/check-in`, 200);
    expect(r.booking.label).toBe("Checked in");
    await this.step("T11");
  }

  /** T7, T8, T11, then G10's pass line: an end state and no timer pending, in the walk and the database. */
  async bookAndGo(): Promise<void> {
    await this.book();
    await this.saidYes();
    await this.weAreHere(this.c.brian);
    // The check-in leaves K22 set. It is cleared when due: the sweep marks it fired and it does nothing.
    const told = await this.notes();
    await this.fire("K22");
    expect(await this.jobResult("plan.expire")).toMatchObject({ action: "not_applicable", status: "happened" });
    expect(await this.notes()).toBe(told);
    await this.check();
    expect(this.walk.end().state).toBe("happened");
    expect([...(await this.timers()).keys()]).toEqual([]);
  }
}
