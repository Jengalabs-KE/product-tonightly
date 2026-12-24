import { versionOf } from "../moderation";
import { randomUUID } from "node:crypto";
import { fillPath } from "@tonightly/contracts";
import { fakeIp, nairobi, signIn, testEnv, type TestEnv } from "../../../../test/helpers";
import type { TakeRequestOf, TakeResponseOf } from "../binder";
import { takeRoutes, type TakeRouteName } from "../contract";

export interface CallError {
  status: number;
  code: string;
  message: string;
  retryAfterSeconds?: number;
}

/** A typed client for the Takes routes; every response is checked against the contract. */
export interface TakesClient {
  call<N extends TakeRouteName>(name: N, req?: TakeRequestOf<N>): Promise<TakeResponseOf<N>>;
}

export function takesClient(env: TestEnv, who: { token: string | null; ip?: string; deviceId?: string; headers?: Record<string, string> }): TakesClient {
  const ip = who.ip ?? fakeIp();
  return {
    async call(name, req) {
      const def = takeRoutes[name];
      const r = (req ?? {}) as { params?: Record<string, string>; query?: Record<string, unknown>; body?: unknown };
      let url = "http://api.test" + fillPath(def.path, r.params);
      if (r.query) {
        const qs = new URLSearchParams();
        for (const [k, v] of Object.entries(r.query)) if (v !== undefined && v !== null) qs.set(k, String(v));
        if (qs.toString()) url += `?${qs}`;
      }
      const res = await env.app.request(url, {
        method: def.method,
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": ip,
          ...(who.token ? { authorization: `Bearer ${who.token}` } : {}),
          ...(who.deviceId ? { "x-device-id": who.deviceId } : {}),
          ...who.headers,
        },
        body: r.body === undefined ? undefined : JSON.stringify(r.body),
      });
      const json = (await res.json()) as { error?: CallError };
      if (!res.ok) throw { status: res.status, ...json.error } as CallError;
      return def.response.parse(json) as never;
    },
  };
}

export interface Person {
  userId: string;
  token: string;
  api: TakesClient;
  ip: string;
  deviceId: string;
}

export interface TakesEnv extends TestEnv {
  anon: TakesClient;
  person(opts?: { ageDays?: number; trust?: number; ip?: string; deviceId?: string }): Promise<Person>;
  staff(role: "moderator" | "founder" | "curator", opts?: { ageDays?: number }): Promise<Person>;
  /** A report's version, as the staff queue gives it when read now. */
  seen(reportId: string): Promise<string>;
  /** The other open reports on the same item with their versions, as the staff queue gives them when read now. */
  others(reportId: string): Promise<{ reportId: string; version: string }[]>;
  place(over?: { category?: string; subcategory?: string; lat?: number; lng?: number; hours?: unknown; claimedBy?: string; verifiedDaysAgo?: number }): Promise<string>;
  event(placeId: string, startsInHours: number): Promise<string>;
}

/** The API test app (Takes routes mounted by buildApp), plus made-up people and places. */
export async function takesEnv(): Promise<TakesEnv> {
  const env = await testEnv();
  if (process.env.TAKES_DEBUG === "1") {
    env.deps.log = { ...env.deps.log, error: (m: string, f?: Record<string, unknown>) => console.error(m, f) };
  }
  // buildApp mounts the Takes routes (src/app.ts, B42).
  const person: TakesEnv["person"] = async (opts = {}) => {
    const ip = opts.ip ?? fakeIp();
    const c = await signIn(env, { ip });
    // Accounts start old and at the default trust, so weights are easy to read; tests change them.
    await env.admin.sql`update public.users set created_at = now() - make_interval(days => ${opts.ageDays ?? 400}),
                          trust_score = ${opts.trust ?? 0.5}, first_name = ${"Test " + randomUUID().slice(0, 4)} where id = ${c.userId}`;
    const deviceId = opts.deviceId ?? `dev-${randomUUID()}`;
    return { userId: c.userId, token: c.token!, ip, deviceId, api: takesClient(env, { token: c.token, ip, deviceId }) };
  };
  return Object.assign(env, {
    anon: takesClient(env, { token: null }),
    person,
    async staff(role: "moderator" | "founder" | "curator", opts: { ageDays?: number } = {}) {
      const p = await person(opts);
      await env.admin.sql`insert into public.staff_roles (user_id, role) values (${p.userId}, ${role})`;
      return p;
    },
    async seen(reportId: string) {
      const [r] = await env.deps.db.service(null, (tx) => tx<{ version: string }[]>`select ${versionOf(tx)} as version from public.reports r where r.id = ${reportId}`);
      return r!.version;
    },
    async others(reportId: string) {
      return env.deps.db.service(null, async (tx) => [...(await tx<{ reportId: string; version: string }[]>`
        select r.id as report_id, ${versionOf(tx)} as version from public.reports r join public.reports me using (target_table, target_id)
         where me.id = ${reportId} and r.id <> me.id and r.status in ('open', 'reviewing')`)]);
    },
    async place(over: { category?: string; subcategory?: string; lat?: number; lng?: number; hours?: unknown; claimedBy?: string; verifiedDaysAgo?: number } = {}) {
      const city = await nairobi(env);
      // Spread made-up places far apart so the 1 km competitor rule only applies where a test wants it.
      const lat = over.lat ?? -1.2 - Math.random() * 0.25;
      const lng = over.lng ?? 36.7 + Math.random() * 0.35;
      const [p] = await env.admin.sql<{ id: string }[]>`
        insert into public.places (name, category, subcategory, location, city_id, listing_status, hours, claimed_by, last_verified)
        values (${`Test Place ${randomUUID().slice(0, 6)}`}, ${over.category ?? "food"}, ${over.subcategory ?? null},
                extensions.st_setsrid(extensions.st_makepoint(${lng}, ${lat}), 4326)::extensions.geography, ${city}, 'live',
                ${over.hours === undefined ? null : env.admin.sql.json(over.hours as never)}, ${over.claimedBy ?? null},
                ${over.verifiedDaysAgo === undefined ? null : new Date(Date.now() - over.verifiedDaysAgo * 86_400_000)})
        returning id`;
      return p!.id;
    },
    async event(placeId: string, startsInHours: number) {
      const city = await nairobi(env);
      const [e] = await env.admin.sql<{ id: string }[]>`
        insert into public.events (title, category, starts_at, ends_at, city_id, listing_status, label, place_id)
        values (${`Test Gig ${randomUUID().slice(0, 6)}`}, 'events', now() + make_interval(hours => ${startsInHours}),
                now() + make_interval(hours => ${startsInHours + 4}), ${city}, 'live', 'verified', ${placeId})
        returning id`;
      return e!.id;
    },
  });
}

export async function expectError(p: Promise<unknown>, status: number, code?: string): Promise<CallError> {
  try {
    await p;
  } catch (e) {
    const err = e as CallError;
    if (err.status !== status || (code && err.code !== code)) {
      throw new Error(`expected ${status} ${code ?? ""}, got ${err.status} ${err.code}: ${err.message}`);
    }
    return err;
  }
  throw new Error(`expected ${status} ${code ?? ""}, but the call succeeded`);
}

/** A Take body with the least a Take needs. */
export const quick = (placeId: string, overall = 4, more: Record<string, unknown> = {}) => ({ body: { placeId, overall, ...more } });

export async function weightOf(env: TestEnv, takeId: string): Promise<number> {
  const [r] = await env.admin.sql<{ weight: number }[]>`select weight from public.takes where id = ${takeId}`;
  return Number(r!.weight);
}

export async function grantLocation(env: TestEnv, userId: string): Promise<void> {
  await env.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface)
                      values (${userId}, 'location', true, 'v1', 'test')`;
}

/** A booking at a place that the venue confirmed, for the "Booked with Plansy" level. */
export async function confirmedBooking(env: TestEnv, placeId: string, userId: string, opts: { confirmedBy?: string; state?: string; hoursAgo?: number } = {}) {
  const code = `TNL-${randomUUID().replace(/-/g, "").slice(0, 5).toUpperCase()}`;
  const state = opts.state ?? "confirmed";
  const [b] = await env.admin.sql<{ id: string }[]>`
    insert into public.bookings (place_id, requested_by, attempt, route, state, requested_slot, confirmed_slot, party_size, code, confirmed_by)
    values (${placeId}, ${userId}, 1, 'whatsapp', ${state}, now() - ${opts.hoursAgo ?? 20} * interval '1 hour',
            now() - ${opts.hoursAgo ?? 20} * interval '1 hour', 4, ${code},
            ${state === "confirmed" || state === "completed" ? (opts.confirmedBy ?? "venue") : null})
    returning id`;
  return b!.id;
}

export async function follow(env: TestEnv, a: string, b: string, mutual = false): Promise<void> {
  await env.admin.sql`insert into public.follows (follower_id, followed_id) values (${a}, ${b}) on conflict do nothing`;
  if (mutual) await env.admin.sql`insert into public.follows (follower_id, followed_id) values (${b}, ${a}) on conflict do nothing`;
}
