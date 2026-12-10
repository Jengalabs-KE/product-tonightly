/**
 * Runs queued notification rows through the real notify policy, for a person who has consented, has
 * one phone and has had nothing today: a row that is written but dropped as stale shows up here.
 */
import { typeDef } from "../../../../services/notify/src/catalogue";
import { DEFAULT_CONFIG } from "../../../../services/notify/src/config";
import { decide } from "../../../../services/notify/src/policy";
import { zoned } from "../../../../services/notify/src/time";
import type { TestEnv } from "../helpers";

/** What the policy does with each `type` row this person has for this Plan. */
export async function delivered(env: TestEnv, userId: string, planId: string, type: string): Promise<string[]> {
  const rows = await env.admin.sql<{ status: string; state: string; approved: boolean }[]>`
    select p.status, m.state, m.join_approved as approved
      from public.notifications n
      join public.plans p on p.id = ${planId}
      join public.plan_members m on m.plan_id = p.id and m.user_id = n.user_id
     where n.user_id = ${userId} and n.type = ${type} and n.payload ->> 'planId' = ${planId}`;
  // Noon, so quiet hours do not come into it whenever the test runs.
  const now = zoned("2027-02-05", "12:00", "Africa/Nairobi");
  return rows.map((r) => {
    const d = decide({
      now,
      tz: "Africa/Nairobi",
      def: typeDef(type)!,
      createdAt: now,
      expiresAt: null,
      crewId: null,
      user: { status: "active", deleted: false, kind: "member" },
      consent: { notifications: true, whatsapp: false, marketing: false, notificationsWording: "C-NOT-2" },
      prefs: { all: null, type: null },
      devices: 1,
      whatsapp: { linked: false, optedOut: false },
      plan: { status: r.status, start: new Date(now.getTime() + 2 * 86_400_000), date: "2027-02-07", member: { state: r.state, approved: r.approved }, isOrganiser: false, startMoved: false },
      counts: { today: 0, todayCapped: 0, week: 0, sameType: 0 },
    }, DEFAULT_CONFIG);
    return d.action === "suppress" ? d.reason : d.action;
  });
}
