# pf20m: screen claims U25 to U67

**Lands only after pf20 is on main.** This branch starts from `origin/claude/pf20-fix3-4oxzai` with `origin/main` merged in. On 23 Dec pf20 was not on main.

Status: finished

Model: as named in the brief. Effort: high.

## Before landing

- `origin/main` moved 7 commits after the merge here. A trial merge has one conflict, in the imports of `apps/api/src/modules/ask/stream.ts`. Keep both sides: main's `latestConsent, readConsent` line, and `freshnessLabel` in the `./agents` import.
- pf20's two migrations (`20261222200000`, `20261222200100`) are older than main's newest. They may need new numbers. This row adds no migration.
- The plan page's first screen was 300.4 KB (limit 300) on pf20 merged with main, before any change of mine. It is 299.2 KB on this branch: the new price helpers sit in the light module `data-dates.ts`, and the "I decide" view now loads only when a plan needs it. pf20 alone does not have this saving.
- `apps/admin` now uses `@tonightly/contracts`. `pnpm-lock.yaml` has 3 new lines for it.

## What changed, claim by claim (the "Done when")

| Claim | What a person sees now | Test |
|---|---|---|
| U25 | Already fixed by pf20: the nightly job lifts the new-account weight. | pf20's takes tests |
| U26 | Web says removals are "in the last 90 days". The job is pf20's. | `web/test/takes-panel-claims` |
| U27 | Offline: "You're offline. This may be out of date." No made-up save time. | mobile `shell/reskin` |
| U28 | A visit check does not say "closed now" from hours older than 7 days. | API `takes.test` |
| U29 | Trending says the hour counted and the 7 days. Old counts are called old. | contracts `data-rules`, API and web `trending`, mobile explore `screens` |
| U30 | "Not checked yet, seen in a source 3 Dec" when nobody checked. | agents `screen-claims-medium`, web `ask-seen-only`, `search.test` |
| U31 | "Listed in our sources, 3 Dec", not "Checked". **Partly: see Nilay 2.** | web `activities.test`, mobile `thing.test` |
| U32 | "Listed by two sources, or checked by our team." and "Found on a public page." **Partly: see Known limits.** | `takes-panel-claims`, mobile screen snapshots |
| U33 | No made-up match percentage. | web `today.test`, mobile `todayRows` |
| U34 | Averages to one decimal. | web `consumer.test` |
| U35 | Tilly warns on an event not checked for days. | agents `screen-claims-medium` |
| U36 | Moved and "expected" events carry a caution. | agents `screen-claims-medium` |
| U37 | No saved-place alert for a cancelled, moved, sold-out or started event. | notify `db/al-producers` |
| U38 | "Free", "from X" or "about X a head", with the check date. | contracts `data-rules`, plan and guest tests |
| U39 | "Fits the budgets given", only when one was given. | huddle-engine `decide` |
| U40 | "Easy to book" only with a ticket link and the event on. | API `contract/screen-claims` |
| U41 | Every opening range still to come, with its day. | agents `screen-claims-medium` |
| U42 | A saved plan pick keeps no price or hours. | agents, web ask tests |
| U43 | Small Tilly cards show source and date. | mobile `ask/optionProof` |
| U44 | A web find says when the page was read. | agents `advisory-finder` |
| U45 | Source name, link and date belong together. | API ask `source-label` |
| U46 | "about KSh X a head" for a place. | web `ask-page`, `ask-tilly` |
| U47 | An old price says ", as of Nov 2026"; never checked says ", not checked". | contracts `data-rules`, web `screen-claims-dates` |
| U48 | "about" before travel times and distances. | web `search.test`, mobile snapshots |
| U49 | Phone says "Until you say, we use 45 minutes." | mobile `night/screens` |
| U50 | "Most of you are free" only above half, else "Best time so far". | mobile `plan/screens` |
| U51 | No made-up end time in the share text. **Partly: see Known limits.** | web `night.test`, mobile `night/logic` |
| U52 | "New on Plansy: X." | notify `templates`, `db/producers` |
| U53 | "ideas for this weekend". | notify `templates`, `db/producers` |
| U54 | The Activity list leaves out what has expired. | notify `db/dry-run-api` |
| U55 | Takes and place-page dates show, with the year when needed. | web `screen-claims-dates` |
| U56 | Venues are told guests see hours as old after 7 days. **The limit itself is Nilay 1.** | web venue `screen-claims` |
| U57 to U59 | Site: date checked, software checks every listing, "Example" printed on made-up pictures. | site `tests/screen-claims` |
| U60 | Sources named; no "data we buy" on the site or privacy page. **Legal terms: Nilay 3.** | site and venue `screen-claims` |
| U61 | Venues are offered only the edits that work. | site and venue `screen-claims` |
| U62 | "Their Takes show in Seen." No nights out promised. | web `takes-panel-claims` |
| U63 | "I'm interested", then "We've noted your interest." | web and mobile `plus` |
| U64 | No "Get 60 asks a day with Plus" until Plus is on sale. | web and mobile `plus`, `ask-signed-in` |
| U65 | No "It doesn't renew by itself". | web and mobile `plus` |
| U66 | Admin says "tell the founder now". | admin `screen-claims` |
| U67 | Admin prints the shared 7-day limit. | admin `screen-claims` |

## For Nilay to decide

1. **How old may a place check be?** The screens and venue words now use 7 days. The venue area still treats confirmed hours as due after 30 days (`apps/api/src/modules/venue/rules.ts`). One limit, weekly or longer for hours a venue confirmed?
2. **Things to do (U31):** after how long is a listing from open data "old"? No mark until you choose.
3. **Venue terms** (`apps/web/app/(venue)/_lib/terms-full.ts`) still say "data we buy". It is legal text, so it is unchanged.
4. **Trending (U29):** old lists stay, labelled as old, because Today already shows them that way. Say if they should be hidden after 2 hours instead.
5. **Privacy switch "Places I've been":** it controls "went to" cards, and nothing can create one yet. Keep or hide?

## Known limits

- U51: the calendar entry still uses a 3-hour stand-in end, because a calendar entry needs one.
- U32: a "verified" badge is still never taken back when a listing changes (`services/discovery/.../writer.py`). The words are now true of how it is given.
- Price lines on search rows and hub cards carry no date; those cards already show the check line.
- Not run: the full suite, the browser journey (`tests/journey`) and the Playwright specs. Two specs have new expected words (`f03-place-page`, admin `f11`).
- One phone test (`night/screens`, the 90-minute trip) failed once when 43 files ran together. The night folder alone passed twice (189).
- Failures seen earlier that also happen without this row's changes: `cost-map` tests in agents and notify (an unlisted adapter in `apps/api/src/lib/limits.ts`, from pfsecip), one API ask `level1` test, and WhatsApp database tests that pass or fail between runs.
- pf20's own open review findings are left for their own task.

## Tests run (last run of the changed test files)

- contracts, all: `Test Files 25 passed (25)`, `Tests 349 passed (349)`
- huddle-engine `decide`: `Tests 22 passed (22)`
- agents: `Test Files 4 passed (4)`, `Tests 72 passed (72)`
- notify unit: `Tests 29 passed (29)`; notify database: `Test Files 3 passed (3)`, `Tests 54 passed (54)`
- API: `Tests 17 passed (17)` (screen-claims, trending), `34 passed (34)` (takes), `2 passed (2)` (source-label)
- admin unit: `Tests 20 passed (20)`; admin `next build` passed
- site: `# tests 12`, `# pass 12`, `# fail 0`
- web, changed files: `Test Files 46 passed (46)`, `Tests 706 passed (706)`
- web plan pages, after the weight change: `Test Files 17 passed (17)`, `Tests 511 passed (511)`
- web first-screen check: `61 measured, 0 over 300.0 KB; biggest ... 299.2 KB`
- mobile: `Tests 1 failed | 704 passed | 2 skipped (707)` (the timing test above); plan, explore and place afterwards: `Tests 456 passed | 2 skipped (458)`
- Typecheck clean for web, mobile, API and admin.

No GitHub Actions were run. Nothing was deployed or paid for. Test data is made up.

## Shared lines (other sessions may touch these)

- `STATUS.md`
- `packages/contracts/src/`: `data-rules.ts`, `data-dates.ts`, `places.ts`, `plans.ts`, `trending.ts`
- API: `places/routes.ts`, `places/trending.ts`, `places/picks.ts`, `editorial/routes.ts`, `pitches/routes.ts`, `pitches/candidates.ts`, `plans/engine.ts`, `takes/takes.ts`, `ask/catalog.ts`, `ask/stream.ts`
- `services/agents`: `finder/router.ts`, `suggest/agent.ts`, `types.ts`
- `services/notify`: `templates.ts`, `facts.ts`, `api.ts`
- `packages/huddle-engine/src/`: `decide.ts`, `scoring.ts`, `types.ts`, `index.ts`
- Web: `consumer/lib/format.ts`, `consumer/plan/PlanHome.tsx`, `consumer/plan/Pitches.tsx`
- `pnpm-lock.yaml`
