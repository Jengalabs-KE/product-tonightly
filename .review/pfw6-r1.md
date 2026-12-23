Round: 1
Findings: 5
Blockers: 0
Majors: 0

Reviewed: `pfw6-product-tonightly-ygox4h` at `23196c3d6`, on a local merge with `origin/main` at `f086470a8` (clean merge, not pushed).
Reviewer: a fresh session that did not write this code. Effort high. Report only; nothing was fixed.

In short: the press, the progress bar and Reduce Motion all work as the hand-over says, on every venue page. Nothing is lost or sent twice. One thing got worse: while the WhatsApp card on the listing page loads, it is now far taller than what replaces it, so everything under it jumps up. It is a one-line fix and worth doing before landing.

Played in a real browser (Chromium, 390 wide, and 1280 for finding 1) on the built site with a stand-in API and made-up data, next to a build of plain `main`. "By reading" means not played.

## Findings

1. [minor, fix first] `apps/web/app/(venue)/_components/listing/BookingCard.tsx:131`. **The WhatsApp card shrinks when it loads, and the cards below it jump up.** The card uses the general form skeleton (three fields and a button). What replaces it is one line and a button, or only a button. `design/MOTION.md` says to reserve the space first and not push other things.

   | WhatsApp setting | Photos card moves, phone, `main` | Phone, this branch | 1280 wide, this branch |
   | --- | --- | --- | --- |
   | Off | 56 px down | 318 px up | 352 px up |
   | On | 116 px down | 258 px up | 292 px up |
   | Waiting for the code | 258 px down | 116 px up | 139 px up |

   - Quick tap: tap "Photos" in the checklist while the card is still loading. With the browser's scroll anchoring switched off, the Photos card ends 318 px above the top of the screen (on `main`: 56 px below it, still in view). With scroll anchoring on, it stays in place. Whether Safari on an iPhone jumps needs a real phone.
   - Minor because nothing is lost or saved wrongly and the person can scroll back. But it happens on every visit to the main venue page.
   - Smallest fix: show one block here, about 50 px high, instead of the form. For example a third shape, `shape="line"`, in `Loading`.

2. [minor] `apps/web/app/(venue)/_components/ui.tsx:29`. **In light mode a page that is loading looks almost empty.** The words ("Loading your menu…") are now for screen readers only. The grey blocks sit straight on the page background on four screens (your venues, opening a venue, menu, claim), at a contrast of 1.08 to 1 (`rgb(236,237,241)` on `rgb(245,246,248)`). Dark mode is 1.27 to 1. In bright light a person may see nothing at all; before, they saw the ring and the words.
   - Smallest fix: keep the words visible above the form blocks, or give the blocks inside `.v-loading` the `--line` colour. The block colour is the kit's, so the kit's own page skeleton may have the same problem.

3. [minor] `apps/web/app/(venue)/_components/VenueArea.tsx:98`. By reading: **opening Bookings, Takes or Help directly shows two different skeletons.** First the form (opening the venue), then the rows (loading the list). The hand-over lists the general shape as a known limit, but not the change from one to the other.
   - Smallest fix: pass `shape="rows"` there when the address ends in `bookings`, `takes` or `help`.

4. [minor] `apps/web/app/(venue)/_tests/motion.test.tsx:57`. **The tests do not check where the row skeleton is used.** I took `shape="rows"` off your venues, bookings, Takes and help: all 8 tests still passed. Nothing checks the WhatsApp card either. The other three changes I broke on purpose (Reduce Motion rule, bar moving by width, disabled cards pressing) were each caught.
   - Smallest fix: one test that those four files contain `<Loading shape="rows"`, and one for the shape chosen in finding 1.

5. [minor] `apps/web/app/(venue)/_styles/venue.css:288` (and `:68`, `:169`). By reading: **the tick row's highlight is not as clear as the other rows'.** The row has no side padding, so the grey touches the tick box and the text. On a holiday row (`.v-special-row`) the background is already the same grey, so only the dim shows.
   - Smallest fix: give `.v-check` the same side padding and negative margin as the other two rows.

## Checked and fine

- **Press:** venue row, logo, checklist row, booking, help and claim cards, tick row, file picker, tab, "more details" and text links all change. Cards and the logo go to 0.97 and 0.85; rows get the highlight and the dim, no scale; text links dim only.
- **Reduce Motion:** no scale anywhere, the dim and highlight stay. The bar jumps to its new place with no slide.
- **Disabled:** for a host (view only), tick rows and booking cards do not react.
- **Progress bar:** the filled part is right before and after (20% to 40%), it slides in between by `transform` over 180 ms, and `aria-valuenow` follows.
- **Double tap:** Save sent one change; the claim's "yes" sent one claim; a venue row added one history entry. Same as `main`.
- **Leaving a page:** with unsaved work a tab asks first, and "no" keeps the edit. Leaving Takes while it loads leaves no error and no stuck skeleton.
- **Keyboard:** the focus ring shows on a row, Enter opens it, Space picks a card, Enter opens "more details".
- **Screen reader (accessibility tree, not a real reader):** loading is one status, "Loading Takes…"; the grey blocks are hidden. The two waits still say their words. Same as `main`.
- **Side scroll:** none on the listing and help pages at 390 px, even with the wider row highlight.
- **Looks:** loading states of home, listing, menu, bookings and Takes captured in light and dark; menu (both), listing (light) and Takes (dark) looked at closely.
- **Browser errors:** none.

## Merge

- With `main`: no conflict. `main` has not moved since the branch last merged it.
- With seven other branches that touch the venue pages or the kit's skeleton file (`oracle/pf22` and six session branches): trial merges showed the same conflicts with this branch as with `main` alone, and none in a file this branch changes. Nothing to settle here.
- On landing: `STATUS.md` still needs its line (the hand-over suggests one), and the branch name breaks the branch-name rule, so land it as a squash or under another name.

## Tests

On `main` + pfw6. One check at a time; the long ones were split into parts that ran side by side.

```
apps/web pnpm typecheck                          exit 0
apps/web eslint (app, src, the rest)             exit 0, 0, 0
apps/web vitest run --shard=1/2
 Test Files  60 passed (60)
      Tests  1052 passed (1052)
apps/web vitest run --shard=2/2
 Test Files  59 passed (59)
      Tests  953 passed (953)
vitest run --project web 'app/(venue)'
 Test Files  6 passed (6)
      Tests  77 passed (77)
apps/web node scripts/first-screen-check.mjs     exit 0, "Budget kept.", 61 screens, limit 300 KB
```

Venue pages: 243.7 to 261.2 KB. The nearest page to the limit is the plan page at 299.5 KB; `main` alone has it at 299.4 KB, and this branch does not touch it.

Not run: database tests (nothing there changed). Not checked: a real iPhone or Android, a real screen reader, Safari.

Tests: pass

Verdict: no blocker and no major. Fit to land; fix finding 1 first if there is a round for it.
