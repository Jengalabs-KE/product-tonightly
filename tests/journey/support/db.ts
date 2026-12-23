/** Reads and a few clock moves on the journey's own empty database, through the local Docker stack. */
import { execFileSync } from "node:child_process";
import { DB_CONTAINER, DB_NAME } from "./env";

export function sql(query: string): string[] {
  const out = execFileSync(
    "docker",
    ["exec", "-i", DB_CONTAINER, "psql", "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", DB_NAME],
    { input: query, encoding: "utf8" },
  );
  return out.split("\n").filter(Boolean);
}

const uuid = (v: string) => {
  if (!/^[0-9a-f-]{36}$/.test(v)) throw new Error(`not an id: ${v}`);
  return `'${v}'`;
};

/** People in the plan who are coming: accounts, and browser guests (who have no account). */
export function goingCount(planId: string): { accounts: number; guests: number } {
  const count = (table: string) => `(select count(*) from public.${table} where plan_id = ${uuid(planId)} and join_approved and state = 'in')`;
  const [row] = sql(`select ${count("plan_members")} || ',' || ${count("plan_guests")}`);
  const [accounts, guests] = row!.split(",").map(Number);
  return { accounts: accounts!, guests: guests! };
}

export const planStatus = (planId: string) => sql(`select status from public.plans where id = ${uuid(planId)}`)[0];

export const lockedNotices = (planId: string) =>
  Number(sql(`select count(*) from public.notifications where type = 'plan_locked' and payload->>'planId' = ${uuid(planId)}`)[0]);

export const bookingRow = (planId: string) =>
  sql(`select state || ',' || party_size from public.bookings where plan_id = ${uuid(planId)} order by created_at desc limit 1`)[0];

/** One more made-up guest, in the plan by name, as if they joined this second. */
export function addGuest(planId: string, name: string): void {
  if (!/^[A-Za-z]+$/.test(name)) throw new Error(`not a first name: ${name}`);
  sql(`insert into public.plan_guests (plan_id, kind, first_name, state) values (${uuid(planId)}, 'named', '${name}', 'in')`);
}

/** The night is days away when a plan is made. This brings it to "now", so "go" can be tried. */
export function makeItTonight(planId: string): void {
  const id = uuid(planId);
  const window = `tstzrange(now() - interval '10 minutes', now() + interval '3 hours', '[)')`;
  sql(`update public.plans set proposed_window = ${window},
         agreed_window = case when agreed_window is null then null else ${window} end,
         plan_date = ((now() - interval '10 minutes') at time zone 'Africa/Nairobi')::date where id = ${id};
       update public.bookings set requested_slot = now() - interval '10 minutes',
         confirmed_slot = case when confirmed_slot is null then null else now() - interval '10 minutes' end where plan_id = ${id};`);
}
