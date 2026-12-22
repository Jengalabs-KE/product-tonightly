/**
 * Seed for the "I decide" browser walk (apps/web/app/(guest)/_e2e/i-decide.e2e.ts, plan/25): made-up
 * places and one signed-in organiser per run. Prints one line of JSON. The plan itself is made in the
 * browser. Run from apps/api: TEST_DATABASE_URL=postgresql://... node_modules/.bin/tsx test/guests/e2e-seed-i-decide.ts
 */
import { signIn, testEnv, type TestEnv } from "../helpers";

const OPEN_LATE = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), ["10:00-02:00"]]));
const place = async (env: TestEnv, name: string, area: string, i: number): Promise<string> =>
  (await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, locality, location, city_id, listing_status, price_per_head_minor, currency, hours, booking_method)
    values (${name}, 'food', ${area}, extensions.st_setsrid(extensions.st_makepoint(${36.78 + i * 0.01}, ${-1.29 - i * 0.005}), 4326)::extensions.geography,
            (select id from public.cities where slug = 'nairobi'), 'live', 180000, 'KES', ${env.admin.sql.json(OPEN_LATE)}, 'whatsapp')
    returning id`)[0]!.id;

const env = await testEnv();
try {
  const a = await signIn(env);
  await env.admin.sql`update public.users set first_name = 'Amani' where id = ${a.userId}`;
  const out = { mlima: await place(env, "Mlima Rooftop", "Westlands", 0), pepper: await place(env, "Pepper Court", "Kilimani", 1), session: { ...a.session, user: { ...a.session.user, firstName: "Amani" } } };
  process.stdout.write(`${JSON.stringify(out)}\n`);
} finally {
  await env.close();
}
