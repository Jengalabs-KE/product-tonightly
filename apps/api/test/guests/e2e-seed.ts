/**
 * Seed for the guest page's real-API browser run (apps/web/app/(guest)/_e2e/guest-real.e2e.ts).
 * Makes two made-up plans the way an organiser would (sign-in, createPlan, createPitch, all through
 * the API's own handlers), one in Simple mode and one in Open mode. Each has two live options and
 * one withdrawn option. A third plan is an RSVP plan, locked from the start on one place.
 * Prints one line of JSON with the link codes and the option names.
 *
 * Run from apps/api, against the database the API under test uses:
 *   TEST_DATABASE_URL=postgresql://... node_modules/.bin/tsx test/guests/e2e-seed.ts
 * Every run makes new plans, so a run never depends on the one before. No real names or numbers.
 */
import { signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

const LIVE = ["Mango Court", "Blue Kettle"] as const;
const WITHDRAWN = "Tin Lantern";
const ORGANISER = "Amani";
const AREA = "Testlands";

const OPEN_LATE = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), ["10:00-02:00"]]));

async function place(env: TestEnv, name: string, i: number): Promise<string> {
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, locality, location, city_id, listing_status, price_per_head_minor, currency, hours, booking_method)
    values (${name}, 'food', ${AREA},
            extensions.st_setsrid(extensions.st_makepoint(${36.78 + i * 0.01}, ${-1.29 - i * 0.005}), 4326)::extensions.geography,
            (select id from public.cities where slug = 'nairobi'), 'live', ${150000 + i * 10000}, 'KES', ${env.admin.sql.json(OPEN_LATE)}, 'whatsapp')
    returning id`;
  return p!.id;
}

async function plan(env: TestEnv, mode: "simple" | "open") {
  const a = await signIn(env);
  await env.admin.sql`update public.users set first_name = ${ORGANISER} where id = ${a.userId}`;
  const live = [await place(env, LIVE[0], 0), await place(env, LIVE[1], 1)];
  const { plan: made } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), mode, options: live } });
  // A third option, then taken back: the guest must never see it.
  const third = await a.client.call("createPitch", { params: { planId: made.id }, body: { placeId: await place(env, WITHDRAWN, 2) } });
  await env.admin.sql`update public.pitches set status = 'withdrawn' where id = ${third.pitch.id}`;
  return { code: made.linkCode!, planId: made.id };
}

/** An RSVP plan (shape D): one place, locked from the start. Guests only say in or out. */
async function rsvpPlan(env: TestEnv) {
  const a = await signIn(env);
  await env.admin.sql`update public.users set first_name = ${ORGANISER} where id = ${a.userId}`;
  const { plan: made } = await a.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), shape: "rsvp", options: [await place(env, LIVE[0], 0)] },
  });
  return { code: made.linkCode!, planId: made.id, status: made.status };
}

const env = await testEnv();
try {
  const out = {
    simple: await plan(env, "simple"), open: await plan(env, "open"), rsvp: await rsvpPlan(env),
    live: LIVE, withdrawn: WITHDRAWN, organiser: ORGANISER, area: AREA,
  };
  process.stdout.write(`${JSON.stringify(out)}\n`);
} finally {
  await env.close();
}
