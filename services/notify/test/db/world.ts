import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { connect, ownDatabaseUrl, type ServiceDb } from "../../src/db";

/**
 * Made-up people, Crews, Plans and places in tonightly_b24, created fresh for each test with new
 * IDs, so tests never see each other's rows. Names come from @tonightly/fixtures' invented cast;
 * there is no real person's data here (repo rule 2). The database is rebuilt from the migrations at
 * the start of each run (global-setup.ts), never the shared one.
 */

export const url = ownDatabaseUrl();
let ownerSql: postgres.Sql | null = null;
let serviceDb: ServiceDb | null = null;

/** As the database owner, for setting up rows. */
export function owner(): postgres.Sql {
  ownerSql ??= postgres(url, {
    max: 3,
    prepare: false,
    onnotice: () => {},
    transform: { column: { from: postgres.toCamel }, undefined: null },
    types: { bigint: { to: 20, from: [20, 1700], serialize: (x: number) => String(x), parse: (x: string) => Number(x) } },
  });
  return ownerSql;
}

/** As the service key, the way apps/api runs services/notify. */
export function service(): ServiceDb {
  serviceDb ??= connect(url, { max: 4, application: "b24-test" });
  return serviceDb;
}

export async function closeAll(): Promise<void> {
  await serviceDb?.close();
  await ownerSql?.end({ timeout: 5 });
  serviceDb = null;
  ownerSql = null;
}

export interface Person {
  id: string;
  name: string;
}

let n = 0;
const handle = (name: string) => `b24_${name.toLowerCase()}_${(++n).toString(36)}${randomUUID().slice(0, 4)}`.slice(0, 30);

export async function nairobi(): Promise<string> {
  const [c] = await owner()<{ id: string }[]>`select id from public.cities where slug = 'nairobi'`;
  return c!.id;
}

export async function area(slug: string): Promise<string> {
  const [a] = await owner()<{ id: string }[]>`select id from public.areas where slug = ${slug}`;
  return a!.id;
}

export interface PersonOptions {
  kind?: "member" | "guest";
  status?: "active" | "suspended" | "deletion_pending";
  /** Push consent; default granted. */
  notifications?: boolean | null;
  whatsapp?: boolean | null;
  marketing?: boolean | null;
  devices?: number;
  whatsappContact?: boolean;
  /** They said themselves they are under 18. Default: no answer. */
  saidUnder18?: boolean;
  dateOfBirth?: string;
  notificationsWording?: string;
  whatsappWording?: string;
}

/** A person with (by default) the notification consent and one phone. */
export async function person(name: string, o: PersonOptions = {}): Promise<Person & { devices: { id: string; token: string }[] }> {
  const sql = owner();
  const id = randomUUID();
  await sql`insert into auth.users (id, email) values (${id}, ${`${id}@example.test`})`;
  await sql`insert into public.users (id, handle, first_name, city_id, kind, status, said_under_18)
            values (${id}, ${handle(name)}, ${name}, ${await nairobi()}, ${o.kind ?? "member"}, ${o.status ?? "active"}, ${o.saidUnder18 ?? false})`;
  const consent = async (type: string, v: boolean | null | undefined, dflt: boolean | null) => {
    const g = v === undefined ? dflt : v;
    if (g === null) return;
    // C-NOT-2: the wording that also covers ideas and alerts (B37 request); tests of v1 set their own.
    const wording = type === "notifications" ? (o.notificationsWording ?? "C-NOT-2") : type === "whatsapp_reminders" ? (o.whatsappWording ?? "c-war-2") : "C-1";
    await sql`insert into public.consents (user_id, type, granted, wording_version, surface) values (${id}, ${type}, ${g}, ${wording}, 'test')`;
  };
  await consent("notifications", o.notifications, true);
  await consent("whatsapp_reminders", o.whatsapp, null);
  await consent("marketing", o.marketing, null);
  const devices: { id: string; token: string }[] = [];
  for (let i = 0; i < (o.devices ?? 1); i++) {
    const token = `ExponentPushToken[b24test${randomUUID().replace(/-/g, "").slice(0, 16)}]`;
    const [d] = await sql<{ id: string }[]>`insert into public.devices (user_id, push_token, platform) values (${id}, ${token}, 'android') returning id`;
    devices.push({ id: d!.id, token });
  }
  if (o.whatsappContact) {
    await sql`insert into public.whatsapp_contacts (phone_hash, user_id, last_inbound_at) values (${`b24-${randomUUID()}`}, ${id}, now())`;
  }
  if (o.dateOfBirth) await sql`insert into public.user_sensitive (user_id, date_of_birth) values (${id}, ${o.dateOfBirth}::date)`;
  return { id, name, devices };
}

export interface PlanOptions {
  status?: string;
  kind?: "plan" | "party";
  /** Start of the agreed window. */
  start?: Date;
  date?: string;
  crewId?: string | null;
  occasion?: string;
  members?: { person: Person; state?: string; approved?: boolean }[];
  placeName?: string;
  deadline?: Date;
}

export async function place(name: string, o: { areaSlug?: string; category?: string; firstSeen?: Date; opensOn?: string; ageLimit?: number; status?: string } = {}): Promise<string> {
  const sql = owner();
  const id = randomUUID();
  await sql`insert into public.places (id, name, category, location, listing_status, source_ids, city_id, area_id, first_seen, opens_on, age_limit, status, confidence)
            values (${id}, ${name}, ${o.category ?? "food"}, extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography,
                    'live', '{}', ${await nairobi()}, ${o.areaSlug ? await area(o.areaSlug) : null}, ${o.firstSeen ?? new Date("2026-01-01T00:00:00Z")},
                    ${o.opensOn ?? null}::date, ${o.ageLimit ?? null}, ${o.status ?? "open"}, 0.95)`;
  return id;
}

/** A Plan organised by `organiser` (added as a member by B08's trigger), locked on a place by default. */
export async function plan(organiser: Person, o: PlanOptions = {}): Promise<{ id: string; placeId: string }> {
  const sql = owner();
  const id = randomUUID();
  const start = o.start ?? null;
  const date = o.date ?? (start ? new Date(start.getTime() + 3 * 3_600_000).toISOString().slice(0, 10) : null);
  const window = start ? `[${start.toISOString()},${new Date(start.getTime() + 3 * 3_600_000).toISOString()})` : null;
  await sql`insert into public.plans (id, organiser_id, title, kind, status, plan_date, agreed_window, proposed_window, crew_id, city_id, occasion, deadline)
            values (${id}, ${organiser.id}, ${o.kind === "party" ? "Zawadi turns 21" : "Friday dinner"}, ${o.kind ?? "plan"}, 'draft', ${date}::date,
                    ${window}::tstzrange, ${window}::tstzrange, ${o.crewId ?? null}, ${await nairobi()}, ${o.occasion ?? "dinner"}, ${o.deadline ?? null})`;
  for (const m of o.members ?? []) {
    await sql`insert into public.plan_members (plan_id, user_id, role, state, join_approved)
              values (${id}, ${m.person.id}, 'member', ${m.state ?? "in"}, ${m.approved ?? true})
              on conflict (plan_id, user_id) do update set state = excluded.state, join_approved = excluded.join_approved`;
  }
  await sql`update public.plan_members set state = 'in' where plan_id = ${id} and user_id = ${organiser.id}`;
  const placeId = await place(o.placeName ?? "Saffron Yard");
  const [pitch] = await sql<{ id: string }[]>`insert into public.pitches (plan_id, place_id, pitched_by) values (${id}, ${placeId}, ${organiser.id}) returning id`;
  await sql`update public.plans set status = ${o.status ?? "locked"}, decided_pitch_id = ${pitch!.id} where id = ${id}`;
  if (o.kind === "party") {
    await sql`insert into public.party_details (plan_id, host_id, visibility) values (${id}, ${organiser.id}, 'private')`;
  }
  return { id, placeId };
}

export async function crew(name: string, members: Person[], createdAt = new Date()): Promise<string> {
  const sql = owner();
  const id = randomUUID();
  await sql`insert into public.crews (id, name, created_by, city_id, created_at) values (${id}, ${name}, ${members[0]!.id}, ${await nairobi()}, ${createdAt})`;
  for (const m of members) await sql`insert into public.crew_members (crew_id, user_id) values (${id}, ${m.id}) on conflict do nothing`;
  return id;
}

export interface NotificationRow {
  id: string;
  type: string;
  state: string;
  channel: string | null;
  class: string | null;
  suppressionReason: string | null;
  content: { title: string; body: string; url: string } | null;
  deliveries: { device_id: string; ticket_id?: string; status: string; error?: string; receipt?: string; channel?: string }[];
  deliverAfter: Date | null;
  sentAt: Date | null;
  attempts: number;
  lastError: string | null;
  costMinor: number;
  payload: Record<string, unknown>;
  dedupeKey: string | null;
}

export async function rows(userId: string): Promise<NotificationRow[]> {
  return owner()<NotificationRow[]>`
    select id, type, state, channel, class, suppression_reason, content, deliveries, deliver_after, sent_at, attempts, last_error,
           cost_minor, payload, dedupe_key
      from public.notifications where user_id = ${userId} order by created_at, id`;
}

/** A notification already sent at `at` (for the limit tests). */
export async function pastSend(userId: string, type: string, cls: string, at: Date, channel = "push"): Promise<void> {
  await owner()`insert into public.notifications (user_id, type, state, channel, class, sent_at, created_at, updated_at)
                values (${userId}, ${type}, 'sent', ${channel}, ${cls}, ${at}, ${at}, ${at})`;
}

/** A fixed clock the test can move. */
export function clock(start: Date) {
  let t = start.getTime();
  return {
    now: () => new Date(t),
    set: (d: Date) => {
      t = d.getTime();
    },
    add: (min: number) => {
      t += min * 60_000;
    },
  };
}
