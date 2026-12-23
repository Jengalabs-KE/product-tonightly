Round: 1
Findings: 5
Blockers: 0
Majors: 1
Minors: 4
Tests: pass
1. [major] apps/web/app/(consumer)/night/_night/card.ts:237 (shown at SquareUpView.tsx:191), apps/mobile/src/features/night/logic/card.ts:336 (shown at screens/SquareUp.tsx:303) The new notice gives the wrong advice to the member who paid the bill. It says "Akinyi joined by the link and isn't in this split. Only Wanjiru can add a guest: ask them to share the split." It shows with "Who paid the bill?" on "I did", which is how the page opens. But whoever shares a split is always the one who gets paid back. Tried on the database: Brian paid 3,000 and did what the notice says. Wanjiru shared the split. Brian, who had already paid the whole bill, now owes 1,000 more, everyone is told to pay Wanjiru's number, and Brian can't start their own ("This Plan already has a Square up"). The organiser has no right way to do it: with Brian first the server refuses, and if they pick Brian as the payer their page says Brian shares the split. Fix: show "ask them to share the split" only when the organiser is picked as the payer. When the member picked "I did", say the guests are not in the split, so the other shares are too high, and to collect the guests' part directly. The full fix is to let the member who paid add guests; the server already accepts it (see "For the orchestrator"). Add a web and a phone test with "I did" and with the organiser picked.
2. [minor] apps/web/src/consumer/plan/squareup-people.ts:37 When the organiser set the head count by hand, a member's calculator leaves people out and does not say so. Tried on the database: a plus-one whose name is hidden is missing (4 listed, 5 coming). For a member who said maybe, every guest is missing (2 listed, 5 coming), which is the fault this work set out to fix. The member can't add them either. The hand-over names the first case, not the second. Fix: when more people are coming than are listed, say so on the page.
3. [minor] apps/web/app/(consumer)/night/_night/card.ts:234, apps/mobile/src/features/night/logic/card.ts:333 The notice is silent about guests the member can't see by name. A member who said maybe sees no guest names, so gets no notice at all with 3 guests coming. A hidden plus-one is not mentioned to anyone but the organiser. The hand-over names the plus-one case only. The count is already in the card, so the notice could say "2 more people are coming".
4. [minor] Same two functions: "joined by the link" is also said of a plus-one the organiser added by name, who never used the link. "Akinyi and Known joined by the link" was shown for one of each. Fix: "Guests Akinyi and Known aren't in this split."
5. [minor] apps/web/app/(consumer)/night/_night/card.ts:240, apps/mobile/src/features/night/logic/card.ts:339 If the organiser has deleted their account, the notice says "Only the organiser can add guests: ask them", and there is no organiser. Read in the code, not run. Same kind of case as finding 1 of `.review/pxbill-r1.md`.
Verdict: not ready to land. Fix finding 1, on web and phone. The web calculator itself is right and could land without the notice.

## What was reviewed

`origin/claude/pxsplit-guest-validation-znh13y` at `e1b74adaa`, on a local merge with `origin/main` at `55b1cafbd` (not pushed). The merge had no conflict. The hand-over says it was built from `origin/main`, not from pf20, so main was merged in. `.handover/pxsplit.md` names no separate task file, so its own "Done when" lines were used.

## The four hard checks

| Check | Result |
| --- | --- |
| Amounts add up | Yes. 20,000 made-up splits through the calculator's own function: 1 to 40 people, members and guests mixed, even and set amounts, all four tips. Every one added up to bill plus tip, with everyone in it once and no share below zero. |
| Nobody charged twice | In the calculator, yes: nobody is listed twice. On the night page and phone, no: finding 1. |
| Nobody left out | Organiser: yes. Member: yes in the calculator, except finding 2. On the night page and phone a member still can't add guests, and is not always told (finding 3). |
| A guest sees and changes only their own share | Yes. A guest with a part sees the list of parts, by design, and can mark only their own. This work changes no server code. The `ps34-bill-split` tests pass on the merge. |
| Pay-to number | The server shows it only to plan members and to guests with a part, only while the bill is open. That is unchanged. But following the notice in finding 1 puts the wrong person's number in front of everyone. |

Other points checked:
- The calculator does not ask for the guest list unless the person is the organiser. For anyone else the server refuses it (403). No hidden name reaches a member: they see "Another person".
- Guests who are out or not approved are not in the split.
- If the guests don't load, the page says so. "Reload guests" keeps the choices made and clears the old shares.
- The new web test fails 7 of 7 with main's `SquareUp.tsx` put back, as the hand-over says.

## Already on main, not counted

- The calculator always says to pay the organiser, even when another member paid. It has no "who paid" choice. Square up notifications open this page.
- Changing who is paying, the tip or the total leaves the old shares on the page until "Work it out" is tapped again.

## For the orchestrator

- "May a member who paid add link guests?" is the real answer to finding 1. The server already takes a split from that member with a guest in it, if it is sent the guest's id (tried: accepted, right amounts, right payer). What is missing is a way for that member to read the ids. It is Nilay's decision, because it also decides which hidden plus-one names they see.

## Tests

All on the merge, after building the shared packages.

- API with the database (`ps34-bill-split`, `pxbill-square-up`, `plans-coming`, `plans-guests`, `wiring2`): `Test Files  5 passed (5)` `Tests  64 passed (64)`
- Own database check for findings 1 to 4 (removed again): `Tests  3 passed (3)`. It prints what happens; the findings come from what it printed.
- Web (`consumer/plan`, `night`, `(guest)`): `Test Files  50 passed (50)` `Tests  936 passed (936)`
- Phone (`features/night`): `Test Files  9 passed (9)` `Tests  207 passed (207)`
- Payments, all: `Test Files  7 passed (7)` `Tests  191 passed (191)`
- Contracts, all: `Test Files  25 passed (25)` `Tests  346 passed (346)`
- Typecheck, web and mobile: exit 0
- Lint of the changed folders, web and mobile: exit 0
- Web build: exit 0. First screens: `63 measured, 0 over 300.0 KB`

A first web and phone run failed only because the shared packages were not built yet. The counts above are from after the build.

Not run: the rest of the API, web and phone suites, the SQL test files (this work has no database change), a real browser and a real phone. On the phone, finding 1 was read from the code, which has the same words and the same "I did" start; the database part is shared.
