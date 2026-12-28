# pxblock-fix1: blocking a person, the repair of review round 1

Status: finished
Ran as: the model and effort the brief sets, unchanged (no name here, as the brief asks). Branch: the one this session was given, from the pxblock branch at 9fced21b5, joined with main at 27ffd33 (first 0aa3865ff, then again when main moved). The review is in `.review/pxblock-r1.md`.

**For the merge session:** the branch name breaks decision 146. Rename it when merging. The three database steps are those of pxblock, unchanged, with the same numbers; look at the numbers again on the day of landing. No new step, no switch.

## What changed
1. **Major 1, the line that says how a plan was decided.** A reader who shares a block with the person named in the line reads "The organiser" in place of the name: in the plan view, the chat and the result page (its summary, reasons and "why"). Everybody else reads what they read before. The name is taken out when the line is read, so **lines written before the block are covered too, with no new database step**, also when the person changed their name since. The same goes for the other lines that name the organiser: a tie, the coin, a place kept, and the line of a plan that is still open. New file: `apps/api/src/modules/plans/decided-by.ts`.
2. **Major 2, the payer's number.** One place builds every bill the API gives out (`view` in `apps/api/src/modules/squareup/routes.ts`), so the check is there. The number is empty for a reader who shares a block with the payer, whoever blocked. Nothing else in the answer differs.
   **On the phone**, a person who owes and got no number saw no words and no buttons, so they could not say that they had paid. They now read "their M-Pesa", with "I've paid" and "I paid in cash" (`apps/mobile/src/features/night/screens/SquareUp.tsx`). No reason is given.
3. **Major 3, words.** `.handover/pxblock.md` and row 2 of `docs/store/STORE-READINESS.md` now say what is true.
4. **Minor 4, a Crew's link.** A member's own Crew link opens the Crew, whoever in it they share a block with. One case is kept: a member whom the **owner** blocked is still refused, because that block takes them out of the Crew. An older test in `crews-link.test.ts` asks for this; it was not changed.
5. **Minor 5.** "An option was turned down" and the offer to change a booking when somebody can't make it no longer go to an organiser or co-organiser across a block. The plan itself still shows the new head count.
6. **Minor 6.** The answer to "Ask for another place" is held back in the same way when the place is changed as when it is kept. The ask still shows as closed.
7. **Minor 7.** Tests both ways for the two places that had none.
8. **Minor 8.** The file is on the allowed list of `tests/unit/visible-name.test.ts`, for that one key only.

## Tests
All on the join with main 27ffd33, on throw-away databases with all 169 steps run in order. Run in parts. The rest of the suite was not run.

```
API part 1: blocking (pxblock-places, plsblock), lock line, fork, handover, timers, votes
                                             Test Files  9 passed (9)    Tests  190 passed (190)
API part 2: Crews, Crew link, plans, card, asks, late close, restore, cancel, album
                                             Test Files  13 passed (13)  Tests  221 passed (221)
API part 3: the lines (decided-by), I decide, guests, move, slots, night, wiring, privacy
                                             Test Files  18 passed (18)  Tests  357 passed (357)
API part 4: bills, messages, group flow, leaving, new organiser, guest pages
                                             Test Files  12 passed (12)  Tests  157 passed (157)
API: routes, coverage, asks, engine paths    Test Files  4 passed (4)    Tests  46 passed (46)
Phone: night (all its files)                 Test Files  9 passed (9)    Tests  234 passed (234)
Old name, store listing, age rating          Test Files  3 passed (3)    Tests  87 passed (87)
```

Types and lint are clean in `apps/api`; types in `apps/mobile`, lint in its night folder. The database rules were not run: no step was touched.

**Red without it.** The new tests against the code before this fix:
```
pxblock-places       Tests  21 failed | 47 passed (68)
phone, no number     Tests  1 failed (1)
old name             Tests  1 failed | 4 passed (5)
```
The two checks of minor 7 were already in the code. With both taken out: `Tests  4 failed (4)`.

## Done when
- All blocking tests green on the join with main: yes, part 1.
- API contract tests of the changed modules (chat, Crews, plans, bills, votes): yes, parts 1 to 4.
- Database rules if a step was touched: none was touched.
- `tests/unit/visible-name.test.ts` green: yes.
- In parts, count lines here: yes. Types and lint clean: yes, as above.
- No test runs any more: yes.
- No migration number changed, no switch, no test weakened: yes. Only new tests, and one entry on an allowed list.

## Known limits
- In a plan or Crew somebody else runs, each can still see that somebody is in, their answer, their votes and their role.
- The API takes the name out when it answers. The stored line still holds it.
- An older line that names an organiser who has since left is matched by the plan's log. An organiser who took over, changed nothing and then left is not in that log.
- A new sentence with a name in it needs its shape in `decided-by.ts`. `apps/api/test/decided-by.test.ts` takes the Simple mode and concierge lines from the engine itself; the others are written out there.
- Not tried on a real phone. The WhatsApp plan flow, which is not switched on, still needs the look the review asks for.

## What is left
- A short second review of the lines changed here.
- At landing: take the pxblock row out of `docs/OPEN-ITEMS.md` (line 74). The review's five rows need not be added: all five are fixed.
- The choice for Nilay in `.handover/pxblock.md` still stands.

## Founder said
Nothing.
