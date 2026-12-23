/**
 * A made-up week for the dry run, in tonightly_b24 only: Otieno (from @tonightly/fixtures' invented
 * cast) in the Friday crew with Amani, a booked Saturday dinner, a saved place that opens on
 * Wednesday, a new event at a place he saved, and a plan invite for the week after. Idempotent: it
 * removes its own rows first. No real person's data.
 *
 *   pnpm --filter @tonightly/notify db:demo
 *   pnpm --filter @tonightly/notify dry-run -- --demo
 */
import postgres from "postgres";
import { ownDatabaseUrl } from "../src/db";

export const DEMO_USER = "00000000-0000-4000-8000-0000000b2402";
const AMANI = "00000000-0000-4000-8000-0000000b2401";
const CREW = "00000000-0000-4000-8000-0000000b24c1";
const PLAN = "00000000-0000-4000-8000-0000000b24a1";
const NEXT_PLAN = "00000000-0000-4000-8000-0000000b24a2";
const SAFFRON = "00000000-0000-4000-8000-0000000b24e1";
const MERCATO = "00000000-0000-4000-8000-0000000b24e2";
const HORNBILL = "00000000-0000-4000-8000-0000000b24e3";

async function main() {
  const sql = postgres(ownDatabaseUrl(), { max: 1, onnotice: () => {} });
  try {
    await sql.begin(async (tx) => {
      await tx`select private.refuse_if_testers()`; // pt3: never beside testers' data
      const city = (await tx`select id from public.cities where slug = 'nairobi'`)[0]!.id as string;
      const westlands = (await tx`select id from public.areas where slug = 'westlands'`)[0]!.id as string;
      // Clear the last demo (cascades from the people and places).
      await tx`delete from public.events where place_id in (${SAFFRON}, ${MERCATO}, ${HORNBILL})`;
      await tx`delete from public.plans where id in (${PLAN}, ${NEXT_PLAN})`;
      await tx`delete from public.crews where id = ${CREW}`;
      await tx`delete from auth.users where id in (${AMANI}, ${DEMO_USER})`;
      await tx`delete from public.places where id in (${SAFFRON}, ${MERCATO}, ${HORNBILL})`;

      for (const [id, name, handle] of [[AMANI, "Amani", "b24_demo_amani"], [DEMO_USER, "Otieno", "b24_demo_otieno"]] as const) {
        await tx`insert into auth.users (id, email) values (${id}, ${`${handle}@example.test`})`;
        await tx`insert into public.users (id, handle, first_name, city_id, declared_18_plus) values (${id}, ${handle}, ${name}, ${city}, true)`;
        await tx`insert into public.consents (user_id, type, granted, wording_version, surface) values (${id}, 'notifications', true, 'C-NOT-2', 'demo')`;
        await tx`insert into public.devices (user_id, push_token, platform) values (${id}, ${`ExponentPushToken[b24demo${handle.slice(-6)}0000]`}, 'android')`;
      }
      const point = tx`extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography`;
      await tx`insert into public.places (id, name, category, location, listing_status, source_ids, city_id, area_id, status, confidence) values
        (${SAFFRON}, 'Saffron Yard', 'food', ${point}, 'live', '{}', ${city}, ${westlands}, 'open', 0.95),
        (${HORNBILL}, 'Hornbill Taproom', 'drinks', ${point}, 'live', '{}', ${city}, ${westlands}, 'open', 0.95)`;
      await tx`insert into public.places (id, name, category, location, listing_status, source_ids, city_id, area_id, status, confidence, opens_on)
               values (${MERCATO}, 'Mercato Verde', 'food', ${point}, 'live', '{}', ${city}, ${westlands}, 'opening_soon', 0.95, '2027-02-03')`;
      await tx`insert into public.saves (user_id, place_id) values (${DEMO_USER}, ${MERCATO}), (${DEMO_USER}, ${HORNBILL})`;
      await tx`insert into public.events (place_id, title, category, starts_at, listing_status, label, status, city_id, confidence, time_zone, first_seen)
               values (${HORNBILL}, 'Jazz night', 'events', '2027-02-12T21:00:00+03:00', 'live', 'verified', 'scheduled', ${city}, 0.95, 'Africa/Nairobi', '2027-02-04T08:00:00+03:00')`;

      await tx`insert into public.crews (id, name, created_by, city_id, created_at) values (${CREW}, 'Friday crew', ${AMANI}, ${city}, '2027-01-20T10:00:00+03:00')`;
      await tx`insert into public.crew_members (crew_id, user_id) values (${CREW}, ${AMANI}), (${CREW}, ${DEMO_USER}) on conflict do nothing`;

      // Saturday 6 Feb 2027, 8pm, booked at Saffron Yard.
      await tx`insert into public.plans (id, organiser_id, title, crew_id, city_id, occasion, status, plan_date, agreed_window, proposed_window)
               values (${PLAN}, ${AMANI}, 'Saturday dinner', ${CREW}, ${city}, 'dinner', 'draft', '2027-02-06',
                       '[2027-02-06T20:00:00+03:00,2027-02-06T23:00:00+03:00)', '[2027-02-06T20:00:00+03:00,2027-02-06T23:00:00+03:00)')`;
      await tx`insert into public.plan_members (plan_id, user_id, state) values (${PLAN}, ${DEMO_USER}, 'in') on conflict (plan_id, user_id) do update set state = 'in'`;
      await tx`update public.plan_members set state = 'in' where plan_id = ${PLAN}`;
      const pitch = (await tx`insert into public.pitches (plan_id, place_id, pitched_by) values (${PLAN}, ${SAFFRON}, ${AMANI}) returning id`)[0]!.id as string;
      await tx`update public.plans set status = 'booked', decided_pitch_id = ${pitch} where id = ${PLAN}`;
    });
    console.log(`Demo week loaded. Run: pnpm --filter @tonightly/notify dry-run -- --demo   (person ${DEMO_USER})`);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

if (process.argv[1]?.endsWith("seed-demo.ts")) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
