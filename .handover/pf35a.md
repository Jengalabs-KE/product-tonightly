# pf35a: one count of who is coming (journey fault F3)

Status: finished

Model: as named in the brief. Effort: medium. Started from `origin/main` at 0f6436e4c.

## For the orchestrator

- **F3 is not closed until the next session lands.** Two web screens I was told not to touch, `Decided.tsx` and `SelfBooking.tsx`, still count account holders only. Until then a browser booking still offers a table for 1. The booking agent does too (see "The booking agent").
- **Until then the two parts of the web plan page can disagree.** With 2 in and 1 maybe, the header says "2 coming · 1 maybe" and the card below says "3 coming".
- **Branch name.** The assigned branch does not follow the naming rule in the repository rules. I pushed only to it, as told. Cherry-pick the `pf35a:` commits to keep the name out of `main`.
- No migration, no new setting.

## Was the fault still there?

Yes, all three parts of F3 were still on `main`. Nothing was skipped.

## What changed

**The server makes one count.** `plans/card.ts` already had the rule, so I moved it into one function, `headCountOf`. The card line and the new field both use it. A head count set by hand wins; otherwise it is everyone who is in and approved: account holders, link guests and named plus-ones.

**The plan read has one new field, `coming`:** `count`, `maybe`, `setByHand` and `names` (first name, and whether they are a guest).

- Names go only to people who are in, and to the organiser. Everyone else gets the numbers.
- A plus-one is counted, and named only once "they know" is ticked.
- No guest id, token, phone or link is in it. A guest who typed a phone number or a link as their name is counted, not named.
- A friend's name comes from the member list as that reader sees it, so what is hidden there stays hidden here.

**Old and new versions work together.** The field is optional and old apps ignore it. New screens read it with `comingOf(plan)`, which counts the members when an older server or a saved copy has no field.

| Where | Now |
| --- | --- |
| Web plan header | "3 coming · 1 maybe", guests in the row of faces. It used to count maybes and people who had not answered. |
| Web night page | "3 going, with Akinyi and Baraka" |
| Phone night card | The same line. Cards already saved on phones still open. |
| Phone Plan home | "3 in · 1 maybe" |
| Phone Who's coming | "In the plan · 3 coming · 1 maybe", with a row for each guest |
| Phone It's on, and the booking form | The table size is the count |

**A maybe no longer adds a seat on the phone.** The phone used to ask for a table for everyone in or maybe; the web form counted only those in. Both now follow the one count. The organiser can still change the number.

**Square up counts nobody twice.** It lists members, then adds link guests from its own list. So guests are kept out of the night card's `people` and sit in their own field. A test holds this, and two whole journeys with a guest split the bill correctly.

Files: `packages/contracts/src/coming.ts` (new), one line in `index.ts`, the field in `plans.ts`; `plans/card.ts`; two lines in `plans/read.ts`; the web and phone files named in the brief; tests.

## For the session that does Decided.tsx and SelfBooking.tsx

Import from `@tonightly/contracts`:

- `Decided.tsx:144`: use `comingOf(plan)` for the count and names, `tableSizeOf(plan)` for "a table for N".
- `SelfBooking.tsx:71`: `setSize((s) => s || String(tableSizeOf(p.plan)))`.
- Then remove the two F3 `test.fail` lines left in `faults.journey.ts`, the F3 workaround in `groups.journey.ts` (lines 203 to 211) and its line in `tests/journey/README.md`.

## The booking agent asks for too small a table: proof and exact change

Both were shown to fail, then to pass with the change below, then put back. Nothing of this is committed.

**1. `tillyBookingSuggest`** (`apps/api/src/modules/bookings/agent/routes.ts:119`). It counts `plan_members` who are in. It also counts people not yet approved, and ignores a head count set by hand. With 1 account holder and 2 browser guests:

```
AssertionError: expected 1 to be 3 // Object.is equality
```

With the change, this example and the file's own tests pass (`Tests  15 passed (15)`).

**2. `services/agents/src/plan/manager.ts`** (lines 155 and 314). With 4 account holders and 2 browser guests, then 2 account holders drop out:

```
AssertionError: expected 4 to be 6
Expected: "Small change: we are now 4 people. Please reply YES if that works."
Received: "Small change: we are now 2 people. Please reply YES if that works."
```

With the change, this example and the two test files that use the manager pass (`Tests  42 passed (42)`). Nothing in `apps/` or `services/` calls `lock` yet, only tests. Whoever wires it must pass `othersComing`, and update it when a guest joins or leaves.

The change for both:

```diff
diff --git a/apps/api/src/modules/bookings/agent/routes.ts b/apps/api/src/modules/bookings/agent/routes.ts
index e07938251..3eabc2da1 100644
--- a/apps/api/src/modules/bookings/agent/routes.ts
+++ b/apps/api/src/modules/bookings/agent/routes.ts
@@ -12,6 +12,7 @@
  */
 import { ApiError, bad, notFound } from "../../../lib/errors";
 import { useApproval as spendApproval, type ApprovalAction } from "../../approvals/gate";
+import { headCountOf } from "../../plans/card";
 import { lockPlanRow } from "../../plans/engine";
 import { requireMember, requireOrganiser } from "../../plans/read";
 import { tillyBooking as TB } from "../../ask/agents";
@@ -116,9 +117,8 @@ export const tillyBookingHandlers: AgentHandlers = {
       if (body.planId) {
         await requireMember(tx, body.planId, user.userId);
         const plan = await lockPlanRow(tx, body.planId, false);
-        const [p] = await tx<{ people: number }[]>`
-          select count(*)::int as people from public.plan_members m where m.plan_id = ${plan.id} and m.state = 'in'`;
-        defaults = { partySize: Math.min(Math.max(p?.people ?? 1, 1), 40), ...(plan.wStart ? { slot: plan.wStart.toISOString() } : {}) };
+        const { total } = await headCountOf(tx, plan);
+        defaults = { partySize: Math.min(Math.max(total, 1), 40), ...(plan.wStart ? { slot: plan.wStart.toISOString() } : {}) };
       }
       const venues = (await demoPlaces(tx)).map((v) => ({ ...v, currency: v.currency ?? "KES" }));
       const s = TB.suggestBooking({ text: body.text, venues, now: new Date(), defaults });
diff --git a/services/agents/src/plan/manager.ts b/services/agents/src/plan/manager.ts
index eb4d3b085..be58e3ea4 100644
--- a/services/agents/src/plan/manager.ts
+++ b/services/agents/src/plan/manager.ts
@@ -61,6 +61,8 @@ export interface Plan {
   bookingId?: string;
   bookedPartySize: number;
   members: PlanMember[];
+  /** People coming who are not in `members` (link guests, plus-ones): the plan's `coming.count` less the account holders who are in. */
+  othersComing?: number;
   state: PlanState;
   timers: { kind: TimerKind; at: string; memberId?: string }[];
   pendingVenueUpdate?: { text: string; reason: string; partySize?: number };
@@ -152,7 +154,7 @@ export class PlanManager {
       id: input.id ?? this.d.ids.next('plan'),
       state: 'locked',
       timers: [],
-      bookedPartySize: input.members.filter((m) => m.status === 'in').length,
+      bookedPartySize: input.members.filter((m) => m.status === 'in').length + (input.othersComing ?? 0),
     };
     this.plans.set(plan.id, plan);
     const start = new Date(plan.start);
@@ -311,7 +313,7 @@ export class PlanManager {
     if (m.status === 'out') return;
     m.status = 'out';
     plan.timers = plan.timers.filter((t) => t.memberId !== memberId);
-    const size = this.going(plan).length;
+    const size = this.going(plan).length + (plan.othersComing ?? 0);
     await this.toGroup(plan, `${m.alias} can't make it. Now ${size} going.`, memberId);
     this.log(plan, 'user', 'plan.member_out', { memberId, size });
     await this.partySizeChanged(plan, size);
```

The failing example for number 1 (save it in `apps/api/test/contract/`):

```ts
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
let env: TestEnv;
beforeAll(async () => { env = await testEnv(); });
afterAll(async () => env.close());
it("Tilly prepares a table for everyone coming", async () => {
  const org = await signIn(env);
  const [demo] = await seedPlaces(env, 1);
  await env.admin.sql`update public.places set name = name || ' (demo)' where id = ${demo!}`;
  await env.admin.sql`insert into public.demo_venues (place_id, script, added_by) values (${demo!}, 'confirms', 'script')`;
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: await seedPlaces(env, 2) } });
  for (const n of ["Akinyi", "Baraka"]) await env.admin.sql`insert into public.plan_guests (plan_id, kind, first_name, token_hash, state) values (${plan.id}, 'light', ${n}, ${randomBytes(32).toString("hex")}, 'in')`;
  const res = await org.raw("POST", "/tilly/booking/suggest", { text: "a table tomorrow at 7:30pm", planId: plan.id });
  const s = (await res.json()) as { draft: { partySize: number } | null };
  await env.admin.sql`delete from public.demo_venues where place_id = ${demo!}`;
  expect(s.draft?.partySize).toBe(3);
});
```

The failing example for number 2, inside a test with a `PlanManager` whose `bookedPartySize` answers 6:

```ts
const plan = await pm.lock({ ...input, members: [a, b, c, d], othersComing: 2 }); // all four are in
expect(plan.bookedPartySize).toBe(6);
await pm.handle(plan.id, { type: 'member_out', memberId: 'c' });
await pm.handle(plan.id, { type: 'member_out', memberId: 'd' });
expect(plan.pendingVenueUpdate?.text).toBe('Small change: we are now 4 people. Please reply YES if that works.');
```

## Tests run

Only the changed files' tests and those beside them. The full suite was not run.

`packages/contracts`:

```
 Test Files  24 passed (24)
      Tests  333 passed (333)
```

`apps/api`: plans-coming (new), plans-card, plans-guests, plans-lifecycle, plans-i-decide:

```
 Test Files  5 passed (5)
      Tests  88 passed (88)
```

`apps/web`: the plan and night folders. 30 page snapshots were updated; I compared them and only the "coming" words and label changed:

```
 Test Files  20 passed (20)
      Tests  596 passed (596)
```

`apps/mobile`: the plan and night folders:

```
 Test Files  19 passed (19)
      Tests  313 passed | 2 skipped (315)
```

After two small lint fixes in the phone tests, those two files again:

```
 Test Files  2 passed (2)
      Tests  37 passed (37)
```

Journey, the F3 cases and both groups of 3:

```
  ✓  F3, fixed: the plan header and the night page count browser guests
  ✘  KNOWN FAULT F3: the decided plan does not count browser guests (Decided.tsx)
  ✘  KNOWN FAULT F3: the table size offered leaves out browser guests (SelfBooking.tsx)
  ✓  a group of 3, full vote, goes from asking to the split bill
  ✓  a group of 3, Simply decide, goes from asking to the split bill
  5 passed (33.5s)
```

The two crosses are expected: they are the next session's files.

Type check is clean for contracts, api, web, mobile and tests. Lint is clean on the folders changed.

## Done when

- **1 account holder and 2 browser guests in, and all say 3:**
  - Server field: yes, `plans-coming.test.ts`.
  - Plan header: yes, `coming.test.tsx` and the journey.
  - Night page: yes, `coming.test.tsx` and the journey.
  - Phone: yes, `coming.test.tsx` (Plan home, Who's coming, It's on, booking form) and `logic.test.ts` (night card). In tests, not on a real phone.
- **A test each for a maybe, a guest who left, one not approved, a named plus-one and a hand-set count:** yes, `plans-coming.test.ts`.
- **No guest's private detail in the field:** yes, the last test there. It looks for the guest's id, token, phone and link in the whole plan answer.

## Known limits

- Someone who joins in a browser and later joins again with an account is counted twice, as the card line already did. The organiser can remove the guest.
- On the night page, guests are named in the line, not as rows in the list below it. Rows would need `NightView.tsx` and the phone's `Night.tsx`, which the brief does not name. The names are ready in `card.coming.guests`.
- Still counting account holders only, not named in the brief: the phone's `Vote.tsx:53`, and the web's `(guest)/_components/plan/ItsOn.tsx:55` and `PlanHome.tsx:219`. I did not check whether they matter.

## What is left

`Decided.tsx`, `SelfBooking.tsx` and the booking agent, as above.

## Shared lines

- `packages/contracts/src/index.ts`: `export * from "./coming"; // pf35a`
- `apps/api/src/modules/plans/read.ts`: one import and one field line.

## STATUS.md line

```
## 23 Dec 2026: one count of who is coming, browser guests included (pf35a, on its branch, not landed)

The plan read has a new field, `coming`: one count made on the server (link guests, plus-ones and a head count set by hand), maybes apart, and first names by the privacy rules. The web plan header, the night page and the phone use it. A maybe no longer adds a seat on the phone. Fault F3 is not closed yet: `Decided.tsx`, `SelfBooking.tsx` and the booking agent still count account holders only (exact changes in `.handover/pf35a.md`).
```
