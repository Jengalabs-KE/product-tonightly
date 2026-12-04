Status: finished
Model and effort I ran as: sonnet, medium
Branch: claude/pexspec-fix2-a1-1pines (from oracle/pexspec tip)

## What I did per finding

1. [major] Round 1 not earned: definition of done and pasted output (below). The fix1 hand-over is outside my file list, so the definition of done lives here, with the real output.
2. [major] Bar place and thing-to-do shown twice: added the rule "One bar, one card" to `docs/product/20-explore-and-things-to-do.md` (lines 54 to 58). A place with a live `Bars and clubs` thing to do shows only as that thing to do in Explore. The place page, booking and reviews stay on the place. `kinds: [place]` leaves such bars out. Place categories (`drinks-bars`, `drinks-rooftops`, `nightlife-clubs`, `rooftop_bar`) match the thing to do, never the place. The mix rule counts a bar once. Ask 7 now sends `kinds: [activity]`.
3. [major] Tonight order: the Tonight window row (line 167) now says events first, then places and things to do together by score, not a strict order. Ask 3 reads "Events first, then the rest by score", with bowling ahead of "Mama Grill".

Findings 2 and 3 are in one commit (99e0f6f) because they edit the same lines and share one test file.

## Definition of done (each edge case and the spec line that answers it)

| Edge case | Spec line |
| --- | --- |
| Bar vs restaurant | line 51 (restaurant or café is a place), line 52 (bar, lounge, club is a thing to do), lines 54 to 58 (one card, kinds and categories) |
| Dated club night | line 52 ("Amapiano night, Saturday 12 Dec, 22:00" stays an event) |
| Rooftop bar that sells the sunset | line 312 (`time.best_at_sunset`), Ask 6 line 728 ("Sky Deck" sundowner as a thing to do) |
| Price not stated | line 84 (Price band: free only when the source says so; else not stated) |
| Point source | line 80 (cited source page or OpenStreetMap/Overture, no paid geocoder) |
| Tonight order | line 167 and Ask 3 line 684 |

## Test and command output

Failing first (before the spec edit): `pnpm exec vitest run unit/explore-spec-bars.test.ts` in `tests/`:

    Test Files  1 failed (1)
         Tests  4 failed (4)

After the fix:

    RUN  v5.1.2 /home/user/product-tonightly/tests
    Test Files  1 passed (1)
         Tests  4 passed (4)

`pnpm exec tsc --noEmit` in `tests/`: no output (clean). `pnpm exec eslint unit/explore-spec-bars.test.ts`: no output (clean).

Grep on the spec:

    54:**One bar, one card.** Bars and clubs are already `places` ...
    55:- `kinds: [place]` never returns a bar that has a live `Bars and clubs` thing to do. ...
    167:| Tonight | 17:00 to 05:00 | Events first ..., then places and things to do together by score ...
    684:- **Reply:** "Tonight in Westlands for 4, under KES 2,000 a head. Events first, then the rest by score." ...
    736:- **Request:** `window: tonight`, `kinds: [activity]`, `categories: [rooftop_bar]`, ...

Not run: the full suite (brief says only what I touched); no database or device tests apply.

## What is left

- The build plan rows for `pex20`, `pex22` and `pex30` should point at the "One bar, one card" rule (not in my file list). Exact change: in `plan/PLANSY-BUILD-PLAN-2026-12-03.md`, add to those three rows "bars with a live Bars and clubs thing to do are shown once, as the thing to do (spec 20, part 1)".
- Review round 2 with a fresh reviewer.

## Founder said
nothing
