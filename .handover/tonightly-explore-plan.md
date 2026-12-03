# Hand-over: tonightly-explore, part plan

Status: blocked

**Blocked on one step only: the push.** The plan is written and committed on `oracle/tonightly-explore-plan-mac` in this worktree (first commit 86c429d, plus this note). `git push -u origin oracle/tonightly-explore-plan-mac` was refused twice by the session's permission check (reason given: sensitive information leakage). I did not try another way round it. To finish, a person runs that one command from this worktree. Nothing else is owed.

## What I did

- Read the rules, decisions, tracker, product docs (05, 08, 09, 16, 17, 19), `plan/10`, the ops source lists, and the code that exists: `services/discovery`, `services/ingest`, `services/vendor-import`, `services/agents`, `apps/api/src/modules/ask`, `packages/ranking`, the Explore and Ask screens. Read the open branches `oracle/plb43`, `oracle/plsocial`, `oracle/plsocial-fix1-mac`, `oracle/pltrend`, `oracle/plvenue`, `oracle/plwa` without checking them out.
- Checked five public provider pages, logged out, no sign-up (Ticketmaster, MET Norway, Brave, Eventbrite, Nominatim). They are listed at the end of the plan.
- Wrote `plan/EXPLORE-AND-TILLY-PLAN-2026-12-03.md`: what exists and 12 gaps; the source map for places, events, things to do and Tilly's live look-ups, each with its free route now and paid route at launch; the system design with a text diagram; quality and trust; 57 queue rows (`pex01` to `pex87`) in 6 waves, in the agency build plan's columns; 11 decisions; risks.
- Added one section with a Next line at the top of `STATUS.md`.
- `plan/README.md` does not exist, so no row was added there.
- Built no code. Ran no installs, builds, servers or Docker. Bought nothing, created no account, sent nothing.

## Things the next person should know

- The queue rows are only in the plan file. They are not yet in the agency build plan's section 3. The priority numbers (131.01 onwards, tier 4) are a proposal.
- Facts marked [U] in the plan are not verified. Row `pex01` checks them.
- Four lanes already in flight must finish before some rows: `plsocial-fix1` (3 blockers), `pltrend` (2 blockers, needs a fix part), `b44v` (held), and the failing ranking test `b46_002` on `main`.
- Found while reading: "tonight" has three different meanings in the code (feeds end at 05:00, Tilly at 03:00, the web page has its own). Row `pex30` makes it one.
- Found while reading: the personalisation consent record is not wired to the ranking switch, and no API route saves onboarding taste. Row `pex31` covers both.

## Open decisions for Nilay (short)

- D1 Ticketing sites: switch on Ticketsasa and Quicket after Nilay reads their terms; Mookh only with written consent. Recommended: yes, and send the partner emails now.
- D2 Meta business verification and App Review: start now (free, slow).
- D3 A model for reading pages while nothing is paid: a small open model on our own server at night.
- D4 Brave search key: 3 Jan as planned (free credit; Brave asks for a card).
- D5 Explore gets the Ask Tilly bar and the time switch; Today keeps the feed.
- D6 "Things to do" as a new kind of item, now, for Nairobi.
- D7 One personalisation switch with clearer words; the advocate checks the words.
- D8 Second city for the data-only dry run: Mombasa.
- D9 Foursquare open places sign-up: skip for now.
- D10 Team inbox for newsletters: when the Plansy domain exists.
- D11 Free keys for other cities: when the first city outside Kenya is picked.

## Wave 1 rows

pex01, pex02, pex03, pex04, pex05, pex06
