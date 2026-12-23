# pt4: nothing in the friends' test can reach a real venue

**Landing order.** The brief says this lands only after pf20 is on main. pf20 is on main now (`8d423874d`). This branch holds main up to `1a34c5bd4`, with main's version of pf20 taken whole. Nothing of pf20 was changed.

Status: finished. Not checked by a reviewer yet.
Model and effort: as set in the brief (effort medium). No helpers.
Migration: none. New setting: none. It is on whenever `TESTER_CODES=on`.

## What changed for people

- A tester opens a real place: its phone, WhatsApp, site, social pages and ticket links are gone. The page says "Booking isn't available in this test. You can still save this and plan it." Saving, planning, maps and rides still work.
- A made-up venue says "Made-up venue" on web, phone and the guest page. It can be booked as before.
- With `TESTER_CODES` off, answers are the same as before. One rule holds in every setting: Tilly sends only to made-up venues, which were already the only ones it could book.

## How it works

One guard: `apps/api/src/lib/venue-guard.ts`. A venue is made-up only if it is on the demo list, its name ends "(demo)", and every contact it has is empty or in the reserved range. All three, or it counts as real.

- **Every answer the API gives passes through it** (`venueOutlet` in `app.ts`), and so does each line of the streamed Ask. Contacts, links and ready-to-send texts for a real venue are taken out. If the check fails, the answer is an error, never the unchecked text.
- **Links out** (`/out/...`): site and tickets are refused for a real venue. Maps and rides go through.
- **Writes** are refused with the same plain sentence: booking it yourself (call, message, walk-in), approving one, asking the desk, and "tell me if a table or ticket frees up".
- **The booking agent** checks at its own send. A refusal is logged.
- **Reminders** that send someone to the venue ("Give the place the final number?" and five more) are dropped for a real venue.
- **Start-up:** with testers on, the API refuses to start if a real sender is set up (WhatsApp, SMS, email). It names the setting, never its value. The standalone WhatsApp server refuses too.
- There is no switch for real venues.

## Done when

1. **A test lists every way out and fails if a new one skips the guard.** Yes: `apps/api/test/venue-guard.test.ts`. It lists every contact-like field in every answer, every route that books or asks, every file that sends or links out, and every reminder about calling a venue. A new one fails until it is guarded or explained. It checks this with invented new ones.
2. **Each is tried with a real-looking venue and refused.** Yes: the same file for fields, links, texts, buttons and start-up; `apps/api/test/integration/pt4-venue-guard.test.ts` for the whole journey on a database, with a tester signed in by code.
3. **Every made-up venue carries its label on web, phone and the guest page.** Yes on the place, event, thing-to-do and decided-plan pages, the web place card, the phone booking sheet, and the guest page's options, pick and "I decide". Tests cover all but three: the web place card, and the phone's event, thing-to-do and decided-plan screens. Small lists (search rows, chat, plan lists) show only the name, which ends "(demo)".

## Tests run

Only the changed files and those beside them, not the full suite.

```
API, the guard (2 files)                    Tests  59 passed (59)
API, sign-in, bookings, alerts, links       Tests  165 passed (165)
API, Tilly, hand-offs, ask, wiring, guard   Tests  218 passed (218)
services/notify                             Tests  278 passed (278)
services/whatsapp                           Tests  870 passed (870)
packages/contracts                          Tests  357 passed (357)
web: plan, guest, consumer pages            Tests  1731 passed (1731)
phone: place, thing, booking sheet          Tests  91 passed | 2 skipped (93)
phone: plan screens, explore                Tests  316 passed (316)
web first screens                           63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB
```

After the last merge of main I ran again the guard tests, the label tests, the types, and the web plan and guest tests (Tests 985 passed (985)); the other lines are from just before it. Lint is clean on the changed files. The guard's own database test found one fault while I built it: a made-up venue with no contact at all was refused. Fixed and tested.

## Known limits

- **Maps and rides stay.** They hold only the position. A map app can still show a real venue's own page and number.
- **A person can always look a venue up and call it themselves.** Tell testers not to.
- **What people type is not checked** (chat, Takes, a link they paste when saving), except links that dial or open a chat. A pasted link can lead to a venue's site.
- Push still goes out, to the testers' own phones only.
- A walk-in at a real place can't be recorded in the test.
- For real places, Google review links, post links and source links are hidden too.
- Staff pages are not changed: staff see the real record.
- Phone, decided plan at a real place: "Book it myself" still shows. Tapping it says booking isn't available. On the web, opening the booking page by its address shows the form, and the server refuses it.
- The list finds new fields, routes and files by their names and code patterns. One with a very unusual name could be missed, but any link that dials or opens a chat is still blanked.

## What is left

- A reviewer's check.
- Before testers start: every demo venue must keep a reserved or empty contact. One with any other number shows as real and can't be booked.
- `.env.staging` must hold no real sender's keys, or the API will not start (`docs/ops/TESTER-CODES.md` says so now).

## Line for STATUS.md

> ## 23 Dec 2026: nothing in the friends' test can reach a real venue (pt4), built, waiting for its check
>
> With `TESTER_CODES` on, bookings are on made-up venues only. A real place can be saved and planned, and says booking isn't available. The API won't start if a real sender is set up. No database step. See `.handover/pt4.md`.

## Founder said

Nothing.
