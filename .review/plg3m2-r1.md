Round: 1
Findings: 10
Blockers: 0
Majors: 1

Reviewed: `git diff origin/main...origin/oracle/plg3m2`, tip 8b84121b (main at f6ae99f3). Files: fork.ts (new), plans/routes.ts, plans/loop.ts (+2 lines, `thenNote` in `loopView` only), contracts plans.ts and routes.ts, `apps/api/test/contract/plans-fork.test.ts` (16 tests), the hand-over. All are on the allowed list. No migration, no notify type.

Round 1 earned (decision 144 (6)): yes. Every Done-when line has a named test, and the hand-over pastes the targeted and contracts count lines and a whole-API run. It also has a self-check per line, known limits, and the shape choices asked for: an RSVP plan forks to "pick a place"; a "when?" plan keeps up to 3 future slots, or becomes "pick a place" when none are left. Typecheck and lint are reported as "all pass" without pasted output, and the database was the builder's own Postgres 16 with stand-in Supabase schemas. Both weaken the evidence a little.

Held under attack (checked in the code):
- Leave and join are one `db.service` transaction. Locks go fork row (routes.ts:303), then parent `for update` (fork.ts:176), with the closed status re-checked after the lock and the delete using `returning`. `forkPlan` locks only the source, so there is no lock cycle. Two joins by one person queue on the fork row. A throw after the leave rolls it back.
- The question comes after every other refusal: closed, link off, removed, blocked, full (routes.ts:308-322).
- Only an approved member of the live parent gets the question (fork.ts:157-158), so the first organiser's first name never reaches a stranger.
- No "yes" by default: no answer returns the question and changes nothing.
- Someone already in the fork returns early with no question (routes.ts:305, test :280).
- `forkPlan` needs an approved member (`requireMember`) before the closed check. "then:" goes through `requireOrganiser` (a co-organiser gets 403).

1. [major] apps/api/src/modules/plans/fork.ts:176-180 with apps/api/src/modules/plans/routes.ts:319-327 When the fork needs approval (the organiser can switch it on after the fork is made), "yes" deletes the person from the first Plan at once and only files a pending join request. If the organiser declines it or never answers, the person is in neither Plan. That gets round the promised rule "a join refused for another reason leaves the person in the first Plan", in normal use. The hand-over names it as a known limit, and the question carries `approvalNeeded`, but nothing stops it. Fix: when the fork needs approval, keep the first membership and do the leave inside `approveMember`, in its transaction. Or refuse "yes" until approved. Add a test: approval on, "yes", decline → still in the first Plan.
2. [minor] apps/api/src/modules/whatsapp/adapters.ts:177-182 (not this part's file) The adapter calls `joinPlan` with no answer. On a fork of a Plan the person is in, it gets `joinApproved: false` and tells them they are waiting for approval. Nothing was filed, and they cannot answer the question in the chat. Nothing changes and no join happens, so it is not taken as a successful join, but the message is wrong. Old app versions read `joinApproved: false` the same way. Fix: return the question with its own result (for example a `leave_first` reason, or a distinct 409 code carrying the question, so old callers show an error instead of "request sent"). Hand the WhatsApp flow to a follow-up part, as the hand-over describes.
3. [minor] apps/api/src/modules/plans/fork.ts:94-99 The fork copies `title`, which is not on the brief's copy list. The fork's link preview shows it to anyone with the link, so a title like "Wanjiru's birthday" travels with it. Fix: start the fork with no title, or let the maker set one.
4. [minor] apps/api/src/modules/plans/fork.ts:73-76, :103 Slots are inserted directly, skipping `setSlots`' checks. On a locked parent the fork's window is the agreed window (:55-56), but every future slot is copied and can fall outside it. Fix: keep only slots inside `[start, end)`, or go through `setSlots`.
5. [minor] apps/api/src/modules/plans/fork.ts:173 and routes.ts:323 "No" returns the general 409 `conflict`. The question response says `state: "invited"` though the person has no membership row. Fix: a dedicated error code, and a neutral state.
6. [minor] apps/api/src/modules/plans/fork.ts:179 The brief asks for a TODO naming plg3n2 where a notification is missing (the first Plan is not told someone left for the fork). It is only in the hand-over, not in the code. Fix: add the TODO line.
7. [minor] apps/api/src/modules/plans/fork.ts:153 Only the direct parent counts: someone in sibling fork A, or in a grandparent, joins fork B with no question. This is disclosed and matches "the first Plan", but should be recorded in G3-PARTS.
8. [minor] apps/api/src/modules/plans/fork.ts:114-134 `removeMember`'s after-leave steps moved into `afterMemberLeaves` (a shared rule, behaviour unchanged). It carries the existing co-organiser hand-over defect: "yes" by the first Plan's organiser fails cleanly, with an error, when the next in line is the co-organiser. It also carries `removeMember`'s behaviour on a booked first Plan. Both belong to plg3m4. Fix: plg3m4 edits `afterMemberLeaves`, not `removeMember`.
9. [low] apps/api/src/modules/plans/fork.ts:93-105 Unlike `createLoopPlan` (routes.ts:556-557), the fork writes no `plan_changes` "mode" row.
10. [low] apps/api/src/modules/plans/fork.ts:29-35, :133 Copies of `freeKeycode` and `queueLockCheck` that can drift. Move both to a shared module such as lock.ts.

Done-when verdicts (tests in apps/api/test/contract/plans-fork.test.ts):
- Fork has `parent_plan_id`, same crew and shape, maker as organiser, no picks or votes: met (:51).
- Non-approved member cannot fork; cancelled, expired, happened cannot be forked: met (:128 outsider 404, pending 404, guest 403; :146 all three 409).
- Joining with no answer changes nothing and returns the question with the first organiser's first name: met (:169, by link and keycode).
- "Yes" leaves and joins in one transaction; "no" refuses and leaves both unchanged: partly (:181, :197 pass and the transaction holds by construction, but an approval-needed fork breaks it: finding 1).
- Refused for another reason (full, link off, removed, blocked) stays in the first Plan: met (:204, also with no answer and a closed fork). Not met for a declined approval (finding 1).
- Organiser leaving: new organiser by `removeMember`'s rule: met (:240; co-organiser case is plg3m4).
- Not in the first Plan: no question: met (:261, also an ignored answer and a first Plan already over).
- "then:" saved, 200 max (201 refused), cleared, organiser only, on the card: met (:289, :312, :325; :341 a fork starts with no line).

Tests: pass, from the builder's runs on its own Postgres 16 (stand-in Supabase schemas): plans-fork, plans-lifecycle, plans, route-table and coverage "Test Files 5 passed (5), Tests 54 passed (54)"; contracts "Test Files 2 passed (2), Tests 12 passed (12)"; whole API 339 passed, 4 failed (linkouts x3, plan-flow x1, shown to fail the same without the change). Not rerun on this Mac (load over 30, disk 98% full, no Supabase). On the real Supabase stack: pending (server DB).
Verdict: fix needed
