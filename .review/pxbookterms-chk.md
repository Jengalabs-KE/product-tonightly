# pxbookterms-chk: one check of the venue terms record

Checked: `claude/pxbookterms-venue-terms-uv52dv` `5d9c7fbaa` + main `1c6f4ed8b`, merged here as `d42eca402`.

**Blockers: 0. Majors: 1. Minors: 3.**
**Tests: pass**

The change does what its brief asked on "turning on booking requests". The major is a nearby path that the change missed. It was there before.

## The merge

- First merge, with main `350d3fca9`: no clash. The branch started from that commit.
- main then moved by 8 commits (stack-g). Second merge: no clash. Both sides changed `whatsapp/routes.ts` and `test/plan-flow.test.ts`, in different places, and git joined them by itself. main's part is the pause switch for the chat plans. It does not touch venue terms.
- All tests below ran on the second merge.

## What was asked, and what I saw

| Asked | Result |
|---|---|
| Draft: no path stores a version or a yes, on the server | **No, one path does.** "Get a new code" on an old claim (M1). Turning requests on, codes sent out before, STOP then START, pause and resume, a worker restart and staff approving an old claim store nothing new. |
| Draft: the same, on the page | The WhatsApp card has no way to turn requests on. The claim page still has the "Get a code" button that leads to M1. |
| The plain line shows | Yes, word for word: on the card (off, pending, stopped, on), in the server's answer and in the WhatsApp reply. A paused venue and a host do not see it; they have no way to turn requests on either. |
| Final: stored only from a real yes | Yes for turning on booking requests: no yes, a false yes or another version is refused and nothing is stored. The claim itself does not ask the server for a yes (N1). |
| No legal words written | Yes. `docs/legal/`, `terms.ts` and `terms-full.ts` are unchanged. The tick box uses the claim flow's own sentence. |
| Nothing else venues need broke | Yes for what I ran. Requests already on stay on and can be turned off. Old claims still finish. The venue page, listing and photo tests pass. I did not run the Takes tests. |
| The read-only query changes nothing | Yes. It ran in a read-only transaction. All four tables were the same before and after. |
| The query returns no names or contacts | Yes. Five columns: table, row id, venue id, state, date. No number, number hash or code hash was in the answer. |
| The query finds every row | Yes. I searched every table in the database for `VT-1`. Only these four hold it, and the counts match (40, 40, 17, 22 on made-up data). |

For the draft checks I counted the rows that name `VT-1` in every table, before and after each step.

## Major

- **M1. While the terms are a draft, "Get a new code" writes a new record that names the draft and holds a yes to booking requests.**
  Someone with a claim from before the switch opens the claim page and presses "Get a code". `POST /venue-claims/:id/code` answers 200 and writes a row in
  `whatsapp_claim_codes` with today's date, `terms_version = VT-1` and `booking_optin = true`. Seen by a test on the real API. If an unused code is still there, the new row replaces it. If the old one was already cleared, it is one more row (34 became 35).
  `apps/api/src/modules/whatsapp/routes.ts:154` and `:164`; the button is `apps/web/app/(venue)/_components/claim/ClaimFlow.tsx:413`.
  - How bad: it copies an earlier yes, turns nothing on, and reaches only claims still waiting from before the switch. But the brief says no path may store it, and N2 of the last review says to treat a new record that names the draft as a major.
  - Fix: while `VENUE_TERMS.final` is false, store the code with `booking_optin = false` and a neutral version such as `none`. Take "they asked for requests" from the claim row, so the WhatsApp reply still says the line.
    Do not close the route: old claims need it to finish. Add a test that failed first.

## Minors

- **N1. Once the terms are final, a claim stores any version it is sent, and the server asks for no yes.** `POST /venue-claims` with `termsVersion: "made-up-9"` answered 201 and stored it.
  Our page sends it only after the tick, and requests stay off for a wrong version. It cannot happen while the terms are a draft, and it was so before.
  `apps/api/src/modules/whatsapp/contract.ts:27`. Fix before the switch: ask for `termsAccepted: true` and the current version, as the booking route now does. The place page's claim request checks the version but has no yes either.
- **N2. Once the terms are final, the "is yours" card can say "Booking requests on WhatsApp are on." when they are off.** A claim that agreed to the draft and finishes after the switch keeps requests off, which is right.
  The card reads the old wish, not the real state, and the WhatsApp reply does not mention it. The venue then waits for requests that never come.
  `apps/web/app/(venue)/_components/claim/ClaimFlow.tsx:435`. Fix: show the sentence only when the venue's WhatsApp state is on.
- **N3. The public site's claim form still takes a yes to booking requests.** The tick box "Plansy may send booking requests for this venue..." is stored as `whatsapp_bookings = true`. I tried it as a signed-out visitor.
  It names no terms version (the database refuses one) and turns nothing on. `apps/site/src/pages/venues/index.astro:50`. The founder's call: keep it as interest before opening, or hide it until the terms are final.

## Agreed with the hand-over's own limits

- The final terms need a new version number. I saw why: with `VT-1` kept, an unused booking-number code from before the switch turned requests on.
- Staff can still record a yes given by phone or email. It stores no terms version. The founder's call.

## Tests

On the second merge. Only changed files, their neighbours and the database tests. The full suite was not run.

- API, WhatsApp module, own database (160 migrations): `Test Files  12 passed (12)`, `Tests  107 passed (107)`
- API, listings, venue listing, place photos, screen claims, venue rules and guard, route table, console actions: `Test Files  8 passed (8)`, `Tests  230 passed (230)`
- Database (SQL) tests, all files, clean database: `Files=75, Tests=5842`, `Result: PASS`
- WhatsApp gateway, all: `Test Files  30 passed (30)`, `Tests  882 passed (882)`
- Contracts, all: `Test Files  30 passed (30)`, `Tests  378 passed (378)`
- Web, venue pages: `Test Files  16 passed (16)`, `Tests  116 passed (116)`
- Phone, `reportClaim`: `Test Files  1 passed (1)`, `Tests  14 passed (14)`
- Admin, unit: `Test Files  23 passed (23)`, `Tests  226 passed (226)`
- Type checks (api, web, whatsapp, contracts, mobile, admin): no errors. Lint on the changed files: no findings.

The new tests are real. I took each guard out in turn and a test failed each time: the draft guard, the yes guard, the version check on codes, the tick on the page, and the line on the page. I put them all back.

My own probes (9 on the API, 3 on the claim page) ran on the first merge and are not committed. The second merge did not change the lines they test.

## Not checked

- No real browser. The pages were checked by component tests.
- No live data. I did not run the query on the live database.
- The two browser runs named in N6 of the last review were not run. They still press the accept box, so they should fail until the switch is on.
