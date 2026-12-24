# pwfix-chk-i: one check of five web and server fixes

Round: the one check
Blockers: 0
Majors: 0
Minors: 11
Tests: pass

| Fix | Majors it had to close | Closed? | Blockers | Majors | Minors |
| --- | --- | --- | --- | --- | --- |
| pwfix-askhalal | pwalk9 M8 | Yes | 0 | 0 | 3 |
| pwfix-guestpages | pwalk5 M3, M4 | Yes | 0 | 0 | 3 |
| pwfix-planstates | pwalk3 M3, M4 | Yes | 0 | 0 | 2 |
| pwfix-guestbill (money) | pwalk5 M1, M2 | Yes | 0 | 0 | 1 |
| pwfix-resend | pwalk3 M1, M2 | Yes | 0 | 0 | 2 |

Checked: all five branches merged onto `origin/oracle/stack-1224d-land` (`232fbb6a3`). The merge is `e56ddcc45`, pushed to this session's branch. No product code was changed by this check.
All cases ran on local databases with made-up data. "Seen" means it was run. "Read" means the code was read only.

## Clashes in the merge

None. No file needed settling by hand.

- One file was changed by two fixes: `packages/contracts/src/plans.ts` (planstates adds `noWinner`, resend adds `clientId`). The changes are in different places and both are there.
- One new database step in all: `20261224090000_pwfix_resend_01_client_ids.sql`. Its number is free and comes last.

## Order of release

**Database step, then API, then web and phone.** The API needs the new columns. The old API refuses the new fields that the web sends for a chat message, a new plan and "I've paid".

## Is each major closed?

For each fix, the old source was put back under the new tests. They failed, and pass again with the fix.

| Part | Old source, new tests |
| --- | --- |
| API (4 files) | `16 failed, 34 passed (50)` |
| Agents (1 file) | `8 failed, 1 passed (9)` |
| Notices (1 file) | `1 failed, 30 passed (31)` |
| Web (10 files) | `30 failed, 50 passed (80)` |

- **pwalk9 M8, "Halal dinner in Westlands".** Seen on database records through the real API: "No place on our list for food in Westlands is confirmed halal yet. Places to check with them first: ..." Each card says "Halal not confirmed. Ask them first." A diet with an allergy keeps both warnings.
- **pwalk5 M3, a called-off event on "I decide".** Seen: the plan says it is called off, "It's on" is refused, and changing the place clears it. The guest page, organiser page, preview and message are covered by tests.
- **pwalk5 M4, the way to a guest's own data.** The line is on every page the walk named, only once the guest has joined.
- **pwalk3 M3, offline on the plans list.** Offline and our fault now have their own words.
- **pwalk3 M4, nothing can win.** Seen for the organiser and a friend. With votes hidden, the friend reads only "can't win yet", so no votes are given away. The notice no longer asks to confirm a pick. Activity uses the same words.
- **pwalk5 M1, "I've paid" for a changed bill (money).** Seen: 12 times "I've paid" and "Start over" were sent together. 10 times the payment was saved for the bill the person saw, and "Start over" was refused. 2 times the bill changed first and nothing was saved. Never was a payment saved for a bill the person had not seen.
- **pwalk5 M2, cancelled bills in a guest's own data.** Old bills say "cancelled, nothing to pay". A bill whose payer left still counts until a new one replaces it.
- **pwalk3 M1 and M2, a second send.** One message and one plan, also when both sends arrive together. Older clients work as before.

## Findings

### pwfix-askhalal

1. [minor] `services/agents/src/finder/router.ts`. **At an hour when every place is closed, the old words remain.** Seen: "Halal dinner in Westlands tonight" gave "I couldn't find food in Westlands tonight" and no places to check. The same question without "halal" also finds nothing open then, so the words are true, but it does name two closest places.
2. [minor] `services/agents/src/finder/router.ts`, `placesToCheck`. **All three places to check can be in a neighbouring area, though the area asked for has some.** Seen. Normal picks come in the same order, so this is not new. Each place is named with its own area.
3. [minor] `services/agents/src/finder/level1.ts`, `verifyCards`. **"Nothing on our list yet" can come back.** Seen by calling the function: it needs an answer with no places to check, and a closest card that fails the last card check. Rare.

### pwfix-guestpages

1. [minor] `apps/api/src/modules/plans/i-decide-state.ts`. **A postponed event is not mentioned on "I decide".** Read. The fix's hand-over says so too.
2. [minor] `apps/api/src/modules/plans/i-decide.ts`. **A yes or no from a page opened before the event was called off is still saved.** Read. The page then says it was called off, so little harm is done.
3. [minor] `.handover/pwfix-guestpages.md`, line 5. **It names the AI model, which decision 146 does not allow.** The five branch names, and this one, break the same rule. Change the line and the names when landing.

### pwfix-planstates

1. [minor] `apps/api/src/modules/plans/loop.ts`, `noWinnerNow`. **After the plan's start time it still says "Add another place".** Seen. By then nothing locks by itself any more.
2. [minor] `apps/web/app/(guest)/_components/guest/GuestApp.tsx`, line 237. **A guest without an account still reads that the winner is shared "when picks close".** Read. The walk's row was about the organiser and a friend with an account.

### pwfix-guestbill

1. [minor] `apps/api/src/modules/squareup/routes.ts`. **An older phone build does not say which bill it showed, so its tap is saved for the open bill, as before.** Covered by a test, on purpose. Only an app update closes it. The person who paid still has to confirm.

### pwfix-resend

1. [minor] `supabase/migrations/20261224090000_pwfix_resend_01_client_ids.sql`, `plans_client_idx`. **In one rare case an organiser can't leave a plan and reads "That already exists."** Seen. It needs all of this: a new plan's answer is lost, the plan passes to a friend, the maker's second try makes another plan, the maker joins the first one again, and the friend then leaves. With different ids the friend can leave. Suggested, not tried: clear the plan's id when it passes to someone else.
2. [minor] **Other sends can still go twice after a lost answer:** the phone app's chat and new plan, "Ask the group", and the bill split posted to the chat. Read. They were not part of the two majors.

## Tests

Changed files and their neighbours, on the merge.

| What | Count line |
| --- | --- |
| API: plans, resend, "I decide" | `Test Files 17 passed (17)`, `Tests 309 passed (309)` |
| API: bills, guests, privacy, wiring, routes | `Test Files 23 passed (23)`, `Tests 283 passed (283)` |
| API: Ask, with its database | `Test Files 17 passed (17)`, `Tests 128 passed (128)` |
| Database tests, all | `Files=73, Tests=5807`, `Result: PASS` |
| Notices | `Test Files 15 passed (15)`, `Tests 279 passed (279)` |
| Notices, with a database | `Test Files 8 passed (8)`, `Tests 116 passed (116)` |
| Agents: finder folder and food needs | `Test Files 4 passed (4)`, `Tests 166 passed (166)` |
| Agents: other finder tests and the evaluation (some files are in both rows) | `Test Files 28 passed (28)`, `Tests 527 passed (527)` |
| Contracts, all | `Test Files 27 passed (27)`, `Tests 362 passed (362)` |
| Web: guest pages and plans | `Test Files 70 passed (70)`, `Tests 1111 passed (1111)` |
| Web: night, Ask and shared code | `Test Files 11 passed (11)`, `Tests 218 passed (218)` |
| Phone: night and Ask | `Test Files 25 passed (25)`, `Tests 597 passed (597)` |

- Type checks: contracts, API, web, phone, agents, notices and the WhatsApp gateway, all clean.
- Lint of the changed files: clean.
- Database steps: all 153 built a new database three times. The new step was then run two more times with no error. The other four steps of 24 December numbered 0600 to 0603 were run a second time with no error.
- Web first screens: `62 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.5 KB.` The plan page has 2.5 KB left.
- The night page test that the guestbill hand-over reports as failing now passes, because the land branch holds its fix.

## Limits

- Not run: the full suites and the browser end-to-end tests, as the brief asks. Nothing was walked by hand in a browser or on a phone.
- `turbo` could not start `pnpm` in this container, so the same scripts were run through `pnpm` directly.
- `scripts/db-start.sh` stopped here at a missing Docker network. The network was made by hand with the same setting and the script then ran. Not changed, not counted.
