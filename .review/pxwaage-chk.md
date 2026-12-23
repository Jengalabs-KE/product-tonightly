# Review pxwaage-chk, round 1

Tests: fail (3 old tests: 2 fail the same on `main`, 1 is a timing race in the test's own set-up; none is from this branch)
Round: 1
Findings: 5
Blockers: 0
Majors: 0
Minors: 5
Outside this branch: 1 (already on `main`, suggested major, needs its own task)
Verdict: the 18+ rule is not weaker. The code can land after two things: Nilay's yes on finding 1, because it changes a rule two earlier checks enforced, and one small merge conflict (see "Before landing").

Reviewed: `whatsapp-age-confirmation-n470te` at `b7438b81e`, merged locally with `origin/main`. Nothing was pushed. `main` moved twice during the check:
- `40d5c1d1a82c46126403e460932bde377ed7e7df`: no conflicts. The API, WhatsApp, contracts and phone results are from this merge. Those files are the same on the newer `main`.
- `909259897b0b1d202d52b325b6d4cbda6399f0d0`: one conflict, in the web plan page. All web results are from this merge.
- `1a34c5bd438a3c882160a0659b633ad677c3f336`, the last one: only one web test file and a hand-over changed. That test was run again on it.
Reviewer: a fresh session that did not write this code. Report only; no code was changed. Made-up data only.

## The question: is the 18+ rule weaker?

**No.** The rule itself is not in the diff. A place marked 18+ still needs a yes from every member who is going, and the account's answer still starts as "not confirmed".

| Tried on the merge, real database | Result |
|---|---|
| Friend joins on WhatsApp and says nothing | Not confirmed, bar blocked |
| Types "yes" | Not taken as an answer, bar blocked |
| Taps "Not now" | Nothing saved, bar blocked |
| Taps "No" | Not confirmed, bar blocked, also when the organiser confirms the leading place |
| Taps "I'm 18 or older" | Saved, bar can be picked |
| Yes, then No | Not confirmed again, bar blocked |
| Two friends, one yes | Bar blocked |
| A friend leaves, then comes back | Asked again, bar blocked again |
| Someone outside the plan taps the button | Refused, nothing saved for anyone |
| Age limit 17, 18, 21, none | Asked and blocked at 18 and 21 only |
| The same tap delivered twice | Acted on once |
| A restart after "No" | Still not confirmed, not asked again |

- The answer is saved only for the person who tapped, through the same code as the app and the web.
- No and no answer read the same to the organiser.
- The new tests catch the fault: on `main` all 7 new WhatsApp tests fail, and 4 of the age tests in `plans-age-declared.test.ts`.

## Findings

1. [minor, needs Nilay's yes] `apps/api/src/modules/plans/loop.ts:721` and `:743`. **The organiser can often work out whose answer is missing.** The hand-over says this is so in a plan of two. It is wider than that: the line follows the plan as people join, leave and answer, so an organiser who sees it change can link it to one person in a plan of any size. No name, count or "no" is shown, and the brief asked for the message. But the pxage checks treated "nobody learns another person's age answer" as a must, and ranked a smaller leak of the same kind as major. This branch reverses that, and `DECISIONS.md` does not record it. Fix: Nilay confirms and it is recorded in `DECISIONS.md`. If he says no, keep the WhatsApp question and drop the organiser's line and message.

2. [minor] `services/whatsapp/src/templates/copy.ts:39`, `apps/web/src/consumer/session/AgeAsk.tsx`, `apps/mobile/src/features/plan/ui/AgeAsk.tsx`. **The friend is not told what the organiser sees.** WhatsApp says "We don't tell the group what you answer". The web and phone cards say "Only you see this". Both were fully true before; now the organiser hears that an answer is missing. Fix: say so, for example "The organiser sees only that an answer is missing, not whose."

3. [minor] `apps/api/src/modules/plans/loop.ts:734`. **The refusal names only the age when something else also rules the place out.** Tried with a bar that is also too small for the group: the organiser reads that it can't be picked "yet" because of ages. The friend then says yes, and it is refused again with the general words. Fix: use the age words only when age is the one reason, or do not promise that the answer is enough.

4. [minor] `services/whatsapp/src/flows/user.ts:134`. **An older vote message skips the question.** If a bar is added after the friend already has In / Maybe / Pass buttons on screen, their tap is saved and they are not asked. The bar stays blocked, so the rule holds, but the friend is not told it is about them until they open the vote list. Fix: ask after the vote is saved.

5. [minor, a product question] `services/whatsapp/src/flows/user.ts:123`. **After "No, I'm under 18" the next message still offers the bar to vote on.** `docs/product/12` section 7 says under 18s cannot see or plan 18+ venues. Until now nobody could tell us "no", so this is the first screen where it shows. "No" is saved as "not confirmed", so the system cannot treat the two differently later. Fix: Nilay decides; the simple step is to leave 18+ places out of the WhatsApp vote list for someone who has not confirmed.

## Before landing

`apps/web/src/consumer/plan/PlanHome.tsx` conflicts with `main` since `909259897`. Both sides changed the line that shows the decided place. Keep both: `settle={sawOpen}` from `main`, and the age line from this branch as the other case:

```tsx
{decided ? <Decided data={data} onChange={() => void reload()} initial={initial?.decided} settle={sawOpen} />
  : open && plan.loop?.ageLine ? <div data-testid="age-line"><Notice tone="plain">{plan.loop.ageLine}</Notice></div> : null}
```

This is how it was merged for the web tests, type check and page weight here, and all pass.

## Outside this branch

- **[suggested major, needs its own task before launch]** `apps/api/src/modules/plans/engine.ts:514`. The 18+ rule reads only an event's own age limit. When the event has none, the limit of the venue it is held at is not used. `DECISIONS.md` row 7 and `docs/product/04` say the venue's limit wins. Run on the merge and on `main`: the same result, so it is old. The new WhatsApp question copies the same reading, so nobody is asked there either. Fix: use the stricter of the two limits in both places, as `ask/catalog.ts` already does.

## Known limits I agree with

These are in the builder's hand-over and are not counted above.

- A co-organiser can pick too, but still gets the general words.
- "We decided in the chat" and an "I decide" plan do not run the 18+ rule. Guests without an account are not counted for age. All three are old.
- Someone active in two plans in turn can be asked again after "No" or "Not now".

## Other checks

- No migration, workflow, dependency or lock-file change. No secret, personal data or vendor name in the added code.
- The button tap is kept without saying which button it was. The logs do not carry the answer.
- Older apps ignore the new field; the contract test covers it missing.
- The phone and web lines were read and tested, not looked at by eye. No real WhatsApp message was sent.

## Tests

All on the local merges named above, on databases built from the 143 migrations. Run from 20:52 to 21:15 Nairobi time.

| What | Result |
|---|---|
| WhatsApp service, all | `Test Files  29 passed (29)`, `Tests  877 passed (877)` |
| Contracts, all | `Test Files  26 passed (26)`, `Tests  358 passed (358)` |
| API module whatsapp | `Test Files  11 passed (11)`, `Tests  89 passed (89)` |
| API module whatsapp offline, with the real SQL | `Test Files  4 passed (4)`, `Tests  29 passed (29)` |
| API module ask | `Test Files  15 passed (15)`, `Tests  118 passed (118)` |
| API module takes | `Test Files  11 passed (11)`, `Tests  143 passed (143)` |
| API module seen | `Test Files  2 passed (2)`, `Tests  20 passed (20)` |
| API module advisory | `Test Files  3 passed (3)`, `Tests  39 passed (39)` |
| API module consents | `Test Files  1 passed (1)`, `Tests  31 passed (31)` |
| API module editorial | `Test Files  1 passed (1)`, `Tests  6 passed (6)` |
| API module freshness | `Test Files  2 passed (2)`, `Tests  20 passed (20)` |
| API main suite, part 1 of 3 (has the age tests) | `Test Files  49 passed (49)`, `Tests  616 passed \| 1 expected fail (617)` |
| API main suite, part 2 of 3 | `Test Files  1 failed \| 47 passed (48)`, `Tests  2 failed \| 612 passed \| 9 expected fail (623)` |
| API main suite, part 3 of 3 | `Test Files  48 passed (48)`, `Tests  658 passed (658)` |
| Web, all | `Test Files  160 passed (160)`, `Tests  2497 passed (2497)` |
| Web, first-screen weight | `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB.` |
| Phone, all | `Test Files  1 failed \| 132 passed (133)`, `Tests  1 failed \| 2095 passed \| 2 skipped (2098)` |

Type checks: API, WhatsApp service, contracts, web and phone, no errors. Lint: no errors on the changed files of all five.

### What failed, and why it is not this branch

| Test | On the merge | On `main` |
|---|---|---|
| API `plans-late-close.test.ts`, "a vote that lands before the worker's lock look" | Fails 4 of 4 | Fails 4 of 4 |
| API `plans-late-close.test.ts`, "voting is asked to close at the start" | Failed 1 of 4 | Passed 4 of 4 |
| Phone `screens.test.tsx`, "Ask (answer)" snapshot | Fails 2 of 2 | Fails 1 of 1 |

- **Late close, first test:** depends on the time of day. The builder saw 10 of these fail earlier in the evening; at about 21:00 only this one does.
- **Late close, second test:** the test asks for a closing time equal to the start, worked out a moment apart, and the API refused it. It is a race in the test's own set-up.
- **A web test that is now fixed:** "a refused refresh clears kept plans" in `pf27fix.test.tsx` failed now and then on the older merges, and 1 time in 12 on plain `main` at `909259897` under load. `main` at `1a34c5bd4` fixes that test. On the merge with it, 6 of 6 runs pass under load.
- **Phone snapshot:** a "Book" button shows that the saved picture does not have.

These three want one small test-only job.
