# pwfix-lastweb

Status: finished

Model and effort: the one the brief set, medium. Three helpers on the same model did pwfix4 and 5, pwfix7 and 9,
and pwfix36.

Fixes the eight tasks of the closing walk (`docs/quality/WALK-2026-12.md` and `.handover/pwalk17b.md` on the walk
branch). Started from `origin/main`, which already holds `oracle/stack-1224h-land`.

## Founder said

Nothing was typed by Nilay in this session.

## What changed

**pwfix1 (the major), web privacy**
- Nd: Contacts says "Finding friends from contacts opens soon.", the phone's words. No question, no yes
  recorded. An earlier yes can still be taken back.
- p6m9: "saved" and error notes show inside the card that was used.

**pwfix2, Tilly's words**
- p2m11: the food warning says "tree nuts" (also "peanuts", "eggs") and wraps inside the card.
- p2m12 (and p9m18): no more "Want me to tell you if one shows up?".
- p2m14: a budget alone is "over your budget"; "needs" only when some are saved or typed.
- p9m17: "something cheaper" keeps the area and kind and lowers the budget.

**pwfix3, Takes**
- p4m5: an unsaved "Yes, I went" says it couldn't save, not "Glad you went".
- p6m10: a failed reaction is said on that Take.
- p6m11: the star buttons can show a focus ring.
- p6m12: a file that isn't a photo says so.
- Nh: the Take page names its place or event, with a link.

**pwfix4 and pwfix5, guest page**
- Nb: once voting time is up and no place can win, it says so and shows no past closing time.
- p5m1: the plan's own name. p5m14: address and directions for a guest who said yes, on an "I decide" plan.
- p5m13: buttons are off until the page is ready. p5m9: "Who came" after the night.
- p5m11: a failed vote's message is on that place. p5m3: a member on the plan sees "You're on this plan".
- p5m6: the bill is higher, with gaps. p5m5: copy buttons. p5m15: "Plan your own night" while there is no app link.

**pwfix7, Square up**
- p4m1, p11m4: after "It hasn't arrived" the payer (member on web and phone, and guest) reads that, and to check
  before sending again. New database step `20261224070600_pwfix7_01_not_arrived.sql`.
- p4m2: why "Start over" is gone. p4m3: clear words for a person who left; no waiting line once settled.
- p5m10: the payer is told the shares come to less than the bill. p4m18: a called-off plan says only that.
- p11m5: the phone hides its waiting line once settled.

**pwfix9, booking page**
- p4m7: an outsider sees "We can't find that plan". p4m8: friends get a page to read, no buttons.
- p4m9: friends read who confirmed, not "by you"; "your OK" is "the organiser's OK".
- p4m10: after a no, the page says so. p4m12: the organiser can cancel a saved table.

**pwfix36, venue pages**
- Nf: without `WA_WITH_API` the venue pages load. What needs WhatsApp answers "opens soon" words.
- The setting is now named in the API and WhatsApp `.env.example` files, the WhatsApp README and
  `infra/staging/staging.env.example`. `infra/staging/compose.yaml` now passes it through; it did not before.
- p13n2 to p13n7 and p13n17: as in the walk. In p13n2 the line does not name WhatsApp as working, because with
  draft terms or the setting off it cannot be turned on.

## Tests run

Failed first:
- privacy `Tests  3 failed | 1 passed (4)`; ask words `Tests  11 failed | 1 passed (12)`; ask card `1 failed (1)`
- takes `Tests  7 failed | 1 passed (8)`
- guest API `Tests  4 failed | 16 skipped (20)`; guest web `Tests  12 failed | 3 passed (15)`; guest "hasn't
  arrived" `1 failed | 14 passed (15)`
- square up web `7 failed | 43 passed (50)`; phone `2 failed | 109 skipped (111)`; booking web
  `4 failed | 37 passed (41)`; API `2 failed | 30 passed (32)` (checked by putting the old route files back)
- venue web `Tests  10 failed | 117 passed (127)`; API runtime `Tests  2 failed | 10 passed (12)`

After, on the joined branch:
- services/agents, whole package: `Test Files  58 passed (58)`, `Tests  2747 passed (2747)`
- ui-web, whole package: `Test Files  31 passed (31)`, `Tests  1405 passed (1405)`
- contracts, whole package: `Test Files  30 passed (30)`, `Tests  378 passed (378)`
- API (WhatsApp, guests, bookings self, square up, bill changed), fresh database from 162 migrations:
  `Test Files  14 passed (14)`, `Tests  226 passed (226)`
- web (privacy, ask, takes, night, guest, venue, self-booking, account): `Test Files  89 passed (89)`,
  `Tests  925 passed (925)`
- mobile night: `Test Files  9 passed (9)`, `Tests  233 passed (233)`
- Type check: contracts, ui-web, agents, api, web, mobile, all clean. Lint on changed files: clean.
- Web build and first screen: `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 298.8 KB.`

The full suite was not run. No CI was run.

## Done when

- Each named item found in the walk and fixed: yes, pwfix1, 2, 3, 4, 5, 7, 9, 36, listed above.
- pwfix1 says opens soon and asks no yes: yes.
- pwfix2 warning in full, plain food names: yes (tested in code, not seen on a screen).
- pwfix7 the payer is not simply asked to pay again: yes.
- pwfix36 no "No such endpoint" on a venue page, setting named in the set-up docs: yes.
- Web first-screen check: kept. The plan page has 1.2 KB left (it was at 297.2 KB before).
- A test that failed first for each task: yes, counts above.
- Tests of changed files and neighbours, type checks: yes.
- No new consent or legal wording: yes.

## Known limits

- No browser or real phone run. Layout at phone width was not looked at.
- `/me/whatsapp` (a friend's settings) and the staff claim routes still answer 404 without `WA_WITH_API`, so
  the staff console's claims page may show the same message.
- `tests/e2e/flows.ts` still says a guest sees "Get the app" after the lock. That now needs an app link set.
- The assigned branch name does not follow rule 8 of `CLAUDE.md`. Rename it when landing.

## What is left

- Check on the live server that `WA_WITH_API` is on.
- Apply database step `20261224070600` when this lands.
- Phone-only words faults in the walk (pwfix22, 29, 31, 35) were not in this brief.
