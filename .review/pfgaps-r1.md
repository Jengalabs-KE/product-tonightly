Round: 1 (independent review of claude/pfgaps-fixes-q7n2at at c4b35fbb against origin/main at 8ccac6ff)
Findings: 12
Blockers: 0
Majors: 2
Tests: pass
Verdict: not clean. Two majors to fix or decide: the delete-account words promise something the code does not do, and the "one rule" for vote totals is not kept by the members' API.

# Findings

1. **major**, `apps/web/app/(consumer)/me/privacy/_parts/DataRights.tsx:16`. "Plans other people are in stay for them" is not true when the other people joined by the link.
   - Why: `private.delete_account` (`supabase/migrations/20261130101800_b08_19_review_deletion.sql`) deletes a plan when it has no `plan_members` and no `party_rsvps`. It does not look at `plan_guests`.
   - Trigger, run on a local database: an organiser makes a plan, a guest joins by the link and votes, the organiser deletes their account and the nightly sweep runs. The plan and the guest rows are gone (0 and 0), and the guest's page went from 200 to 404.
   - This sentence is new in this branch. `delete-scope.test.tsx:18` checks that the sentence is there, so the test locks in the wrong promise.
   - Smallest fix, words only: "Plans with other members stay for them. Plans where everyone else only used the link are deleted." Or change the code: add `and not exists (select 1 from public.plan_guests g where g.plan_id = p.id)` to the delete. That keeps guests' plans, with no organiser. Which one is Nilay's call.

2. **major**, `apps/api/src/modules/votes/routes.ts:138` (`planTotals`). The rule "totals only after your own vote" is applied on members' screens, not in the members' API.
   - Trigger, run: one member votes, a second member who has not voted calls `GET /plans/:id/totals` and gets `[1,0,0]`. The data API view `plan_vote_totals` gives that member the same counts. By reading, the live broadcast (`private.broadcast_plan`) also sends full counts to every member.
   - An old phone app against this API shows a member who has not voted the totals once 3 people have voted.
   - The gap was there before this branch and the diff does not touch it. It is listed because the branch says one rule now holds for the app and web, and `plan/02-data-model.md:99` says the view is readable only after your own vote. The guest API does keep the rule.
   - Votes the organiser hid are safe here while the vote is open: the answer has no counts.
   - Smallest fix: in `planTotals`, while the plan is open and the caller has no vote, return `pitches: []` and `voters: 0`. Old phones then show no totals. The view needs the same condition, and the broadcast should carry no counts. If this waits, say in STATUS.md that only the screens keep the rule for members.

3. minor, `apps/web/src/consumer/plan/Pitches.tsx:90`. The web treats every plan that is not open as decided (`!isOpen`), so an expired plan counts. The phone and the member vote card use `isDecided`.
   - Trigger: votes are hidden and the plan expires with no decision. The API sends the counts (run), and by reading the web page shows them to a member who never voted. A cancelled plan is safe on this page because the list is not drawn, though the API sends its counts too.
   - Fix: test for locked, booking, booked or happened, as the other screens do.

4. minor, `apps/web/src/consumer/plan/PlanSections.tsx:494` and `apps/mobile/src/features/plan/ui/Seats.tsx:115`. The organiser's "Hide votes" switch says "You still see them" and, when off, "everyone sees the counts as votes come in". With the new rule an organiser who has not voted sees no counts, and nobody else does before voting.
   - Fix: "You still see them once you've voted" and "Off: people see the counts once they've voted".

5. minor, `apps/web/app/(consumer)/privacy/page.tsx:16`. The live privacy page still says "Everyone in the plan sees live vote totals". The hand-over lists this gap for the draft notice only.
   - Fix: use the new sentence.

6. minor, `packages/contracts/src/vote-totals.ts:12`, shown at `Pitches.tsx:95` and `VoteCard.tsx:106`. "You see the totals once you've voted" also shows when the organiser hid the votes, where it is false, and on the web after the decision, where everyone sees them. The guest page and the phone leave it out when votes are hidden.
   - Fix: do not show the note when `totals.hidden` is true or the plan is decided.

7. minor, `apps/api/src/modules/guests/routes.ts:181`. After the decision, the API sends totals to guests who never voted, but no guest screen shows them: the decided guest page draws no counts.
   - Anyone with the link can tap join on a decided plan and get the counts at once (run), unless the plan needs approval.
   - A guest whose `join_approved` is false also gets them (run, with the row set by hand). No route makes such a guest today.
   - Fix: add `g.joinApproved` to the check. Either show the totals on the decided page or do not send them.

8. minor, `apps/api/src/modules/guests/routes.ts:181`, and the same `votes.size > 0` check on web and phone. A vote on a place later withdrawn still counts as "voted", so that person sees totals for the places left without a counted vote (run for the guest).
   - Fix: count only votes on active places.

9. minor, `apps/web/src/consumer/plan/Decided.tsx:156`. A booking saved outside the plan's limits waits for the organiser's OK and leaves the plan `locked`. The link then still says "Booked it? Save it here", though one is saved (by reading).
   - Fix: "Booking" as the label for a locked plan, or read the booking first.

10. minor, `DataRights.tsx:12-19`. The web words do not say what is kept. The phone app does: booking and payment records, proof of consents, reports of abuse (`apps/mobile/src/features/settings/Data.tsx:126`). The web also does not say that a shared plan is left with no organiser (run: `organiser_id` is null).
    - Fix: add the phone's sentence.

11. minor, `apps/mobile/src/features/plan/__tests__/logic.test.ts:42`. The test "founder decision 4: totals only from 3 voters, or after the lock" is now empty. It passes, checks nothing, and names a dropped rule.
    - Fix: delete it.

12. minor, `packages/contracts/src/guests.ts:45`. The contract comment says totals come "once the plan is decided", but not that the link alone gets none. `apps/web/app/(guest)/_lib/guest/contract.ts:28` still has the old rule.
    - Fix: one line in each.

# What was tried

**Guests** (API answers, local database, simple and open plans). "-" means no counts were sent.

| Case | Votes shown | Votes hidden |
| --- | --- | --- |
| Not voted, plan open | - | - |
| Voted, plan open | counts | - |
| Changed vote, plan open | counts | - |
| Pick cleared, simple plan | - | - |
| Said "can't make it" without voting | - | - |
| Not voted; locked, booking, booked, happened | counts | counts |
| Link alone, every state | - | - |
| Cancelled or expired | 404 | 404 |

- Names stayed null for a guest who is not in, in every decided state. No other person's choice was sent.
- A removed guest's old token: 401 on an open and a decided plan. A token from another plan: 401. Tokens from before a link reset: 401 (the existing test passes).

**Booking link**

- By reading, only the organiser of a locked, booking or booked plan whose winner is a place sees the link. The view tests cover the organiser in all three states, and a member on a locked plan only.
- API, run in voting, locked, booking, booked, happened, cancelled and expired:
  - Member and co-organiser: can read the booking (200), cannot save one (403).
  - Outsider: 404 for both.
  - Organiser: 409 in every state except locked and booking, where saving is allowed and was not tried in this probe.
- A member who types the address still sees the form, and the API refuses the save. That was so before this branch.

**Old and new versions together** (by reading)

- No request or answer shape changed.
- New phone app, old API: works, because it uses only fields that were already there.
- Old phone app, new API: works, with its old 3-voter rule (finding 2).

**Delete-account words**

| Words | What the code does | True? |
| --- | --- | --- |
| Signed out on other devices now | Other sessions ended at the request | Yes |
| After 7 days | 7 days, then the next nightly run at 03:00 Nairobi | Yes |
| Account, profile | Deleted | Yes |
| Plans you alone are in | Deleted, and so are plans with only link guests | Not the whole truth (finding 1) |
| Votes, messages | Deleted (run: 0 and 0 left in a shared plan) | Yes |
| Saves, private answers, contact matches | Deleted with the account (foreign keys read from the database) | Yes |
| Plans other people are in stay | Only if another member is in it, or a party has answers | No (finding 1) |
| Until then you can sign in and keep it | Yes (the existing test passes) | Yes |

# Tests

Run on a local database built from all the migrations, at the branch head.

```
api, database   plans-guests (with the new totals test), test/guests, guest-gone-pitches   Tests  98 passed (98)
api, database   hidden votes, votes-keys, plans, plan-rules, plans-slots                   Tests  70 passed (70)
api, database   privacy, bookings-self, bookings-self-checkin, album                       Tests  72 passed (72)
contracts       all                                                                        Tests  282 passed (282)
mobile          src/features/plan                                                          Tests  138 passed | 2 skipped (140)
web             (guest), me/privacy, consumer/lib, consumer/test                           Tests  502 passed (502)
web             consumer/plan views                                                        Tests  391 passed (391)
review probe    guests, members, booking roles, deletion (not committed)                   Tests  8 passed (8)
typecheck       contracts, api, web, mobile                                                no errors
eslint          changed files                                                              no errors
```

Earlier runs failed because of my set-up, not the branch: workspace packages were not built, and parallel runs shared one fake-phone counter. The counts above are from the clean reruns.

Not run: the rest of the API suite, the browser tests, a real phone, a live site. No screenshots were taken.
