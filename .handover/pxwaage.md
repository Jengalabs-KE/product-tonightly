# PXWAAGE: WhatsApp asks for the 18 or older answer

Status: finished
Branch: `claude/whatsapp-age-confirmation-n470te`, from `origin/main` at `40d5c1d1a` (still the tip when this was written).
Model and effort: as set in the brief's header line, not changed during the session.

## The fault

Someone who joined on WhatsApp was never asked if they are 18 or older. No answer counts as not confirmed, so one such friend kept the whole group from an 18+ place, and nobody was told why.

## What changed

**The friend, on WhatsApp**
- When the plan has an 18+ place and the person has not said they are 18 or older, they are asked right after they join.
- They are asked again in place of the vote ("Vote now", typing "vote", or choosing a spot) until they tap a button.
- Buttons: "I'm 18 or older", "No, I'm under 18", "Not now".
- Yes is saved where the app and the web save it, so it is one answer everywhere.
- No is saved as not confirmed, also when it takes back an earlier yes. They can still vote.
- "Not now" saves nothing. Typed words such as "yes" are never taken as an answer.
- After a tap they go straight on to the vote and are not asked again on that plan, also after a restart. We keep only that a button was tapped, not which one.
- Someone who is not in the plan cannot answer with a copied button.

**The organiser**
- On an open plan: "An 18+ place is on the list, and an age answer is missing. It can't be picked until everyone going has told us they're 18 or older." Shown on both web plan pages and the phone plan page (new `loop.ageLine` in the contract, optional, organiser only).
- When they try to pick, move to, or confirm such a place, the refusal says the same instead of "doesn't fit everyone's needs".
- It never says who, how many, or whether it was a no or no answer.

**The 18+ rule itself:** not touched. The engine still needs a yes from everyone going.

No migration. No new WhatsApp template. `docs/product/04-group-decision.md` has one new row.

## For Nilay to know

1. **This changes an earlier choice.** Until now the organiser was told only "doesn't fit everyone's needs", on purpose. Three checks in `plans-age-declared.test.ts` that held the old words now hold the new ones.
2. **In a plan of two, "an age answer is missing" can only mean the other person.** No name is given, but the organiser can work it out. The brief asks for the message, so it shows at every size.
3. **People who were only invited are left out of the message** (the general words stay). Otherwise adding someone to a plan would be a way to look up their age answer.

## Tests run

Made-up data, local database built from all 143 migrations.

| What | Result |
|---|---|
| WhatsApp service, all | `Test Files  29 passed (29)`, `Tests  877 passed (877)` |
| API module whatsapp (new `age-ask.test.ts`, 7 tests) | `Test Files  11 passed (11)`, `Tests  89 passed (89)` |
| whatsapp offline, with the real SQL | `Test Files  4 passed (4)`, `Tests  29 passed (29)` |
| ask | `Test Files  15 passed (15)`, `Tests  118 passed (118)` |
| takes | `Test Files  11 passed (11)`, `Tests  143 passed (143)` |
| seen | `Test Files  2 passed (2)`, `Tests  20 passed (20)` |
| advisory | `Test Files  3 passed (3)`, `Tests  39 passed (39)` |
| consents | `Test Files  1 passed (1)`, `Tests  31 passed (31)` |
| editorial | `Test Files  1 passed (1)`, `Tests  6 passed (6)` |
| freshness | `Test Files  2 passed (2)`, `Tests  20 passed (20)` |
| API plans, half 1 | `Test Files  15 passed (15)`, `Tests  304 passed (304)` |
| API plans, half 2 | `Test Files  1 failed \| 14 passed (15)`, `Tests  10 failed \| 236 passed (246)`, see below |
| API guests and privacy | `Test Files  11 passed (11)`, `Tests  157 passed (157)` |
| Contracts, `contracts.test.ts` | `Test Files  1 passed (1)`, `Tests  11 passed (11)` |
| Web, member plan pages | `Test Files  21 passed (21)`, `Tests  600 passed (600)` |
| Web, link plan page (3 files) | `Test Files  3 passed (3)`, `Tests  16 passed (16)` |
| Phone, plan (4 files) | `Test Files  4 passed (4)`, `Tests  56 passed (56)` |

Type checks clean: API, WhatsApp service, contracts, web, phone. Lint clean on the changed files.

**The 10 failures are not from this work.** All are in `plans-late-close.test.ts`, "no place could win when the vote closed, with hours to spare". The same 10 fail with the source of `origin/main` put back (`Tests  10 failed | 23 passed (33)`). Likely cause, not proven: the tests make a plan 8 hours from now, and I ran them at 19:00 Nairobi time, so the plan falls on the next day and its vote closes at another time.

## Done when

- Asked on WhatsApp, before the vote, when the plan has an 18+ place: yes.
- The organiser is told an age answer is missing, with no name: yes.
- The 18+ rule is not weakened; no answer is not confirmed: yes.
- Test, join by WhatsApp with a bar plan, yes / no / no answer: yes, all three in `age-ask.test.ts`.
- All API module tests, WhatsApp too: run, all pass.
- API plans tests: run, all pass but the 10 above.
- WhatsApp service tests and type checks: run, all pass.

## Known limits

- Not tried with a real WhatsApp message; the tests use the repo's stand-in.
- Nobody is messaged out of the blue. If a bar is added after someone joined, or they joined before this change, they are asked the next time they go to vote. Writing to them first would need a new approved template.
- Someone who talks on WhatsApp about two plans in turn can be asked again after a "No" or "Not now".
- The co-organiser still gets the general words.
- Seen, not changed: on an "I decide" plan, and with "We decided in the chat", the organiser's word stands and the 18+ rule does not run. So WhatsApp does not ask on an "I decide" plan, and no line shows there.

## For the landing

- API, WhatsApp worker, web and phone. The API alone already fixes the block; older apps ignore the new field.
- Line for `STATUS.md`: "pxwaage: WhatsApp asks for the 18 or older answer before the vote, and the organiser is told when one is missing, never whose."

## What is left

- `plans-late-close.test.ts` in the evening, as a small job of its own.
- Nilay's view on point 2 above.
