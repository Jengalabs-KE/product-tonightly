# pxanyage2: what comes first, and our words

Status: finished
Model and effort: the model the brief set, medium.
No database step. No new setting. API, web, phone, site and notify can land in any order; the API carries most of the rule.

## What changed

- **One rule, one file:** `packages/ranking/src/engine/nightlife.ts` says what counts as a bar, a club or a drinks offer, and when a plan asks for nightlife (its occasion is drinks or a night out). `services/notify/src/nightlife.ts` is a copy, because notify builds alone; a test keeps the two level.
- **First screens and defaults:** Today, Trending, Explore rows, unfiltered places, events and things to do leave bars and clubs out. A filter, a search, or a plan for drinks or a night out brings them back. The same goes for ideas inside a plan, "I decide" and Tilly.
- **Order:** drinks and nightlife come last in filters, occasions, tastes and the website's kinds.
- **Offers and notifications:** no alcohol offers, and no bar as our own idea.
- **Our words and pictures:** drinks taken out of examples, sign-up, store text and two drawings (the rooftop and the choma picture). "Sundowner" now reads "Sunset". The store picture's gin event is now a chef's table.
- **Store answers:** `docs/product/27-store-age-rating.md`, with `tests/unit/store-age-rating.test.ts`. The old answers in `docs/store/listing.md` section 5 now point to it.

## Tests run

Everything ran on this machine. Nothing ran on GitHub.

| What | Count line |
| --- | --- |
| ranking, unit | `Tests  378 passed (378)` |
| ranking, database | `Tests  140 passed (140)` |
| agents | 2704 passed |
| notify, unit | `Tests  282 passed (282)` |
| notify, database | 123 passed, 1 failed; fixed, then the two producer files 46 passed. Whole set not run again. |
| API module tests, own settings | advisory 39, consents 31, editorial 6, freshness 20, seen 20, takes 154, whatsapp 97, whatsapp offline 29 (9 skipped); ask, whole: `Tests  130 passed (130)` |
| API files beside the change | 549 passed, 14 failed on the first pass; all fixed and run again by file. Last run of the six main ones: `Tests  59 passed (59)` |
| contracts | `Tests  376 passed (376)` |
| tokens | 22 passed |
| ui-web | `Tests  1405 passed (1405)` |
| ui-native | `Tests  1366 passed (1366)` |
| web, whole | `Tests  2738 passed (2738)` |
| phone, whole | `Tests  16 failed | 2397 passed | 2 skipped (2415)`: old words and order in tests. All fixed, then run again by folder: explore v3 96, onboarding 157, ui screens 20, ask + plan + under-18 screens 65, thing 13, all passed. Whole suite not run again. |
| site | `pass 37`, `fail 0`; astro check 0 errors |
| store text and store age | `Tests  77 passed (77)` |
| web first-screen check | `First screens: 66 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 298.3 KB.` |

Type checks: clean for ranking, notify, agents, API, web and phone. Lint: clean on the changed files. Snapshots were updated only after reading the differences: words, order and the two drawings.

## Done when

1. Food, activities, outdoors and family first; bars not on the first screen and not a default: **done**.
2. No drinks promotions, drinking pictures or jokes: **done** for our own words, pictures and notifications. Made-up test data still holds a few, such as "Gin tasting".
3. Store file with true answers and screens, Google 13 and over, rules read on the stores' own pages: **done**, with the limits below.
4. Tests, type checks, first-screen check: **done**, as above.

## Known limits

- **The stores' exact questions are not published.** Apple's two age pages were read through a tool that shortened them. Check the table against the real form.
- **Apple's "Infrequent" for alcohol is a judgement.** If a reviewer sees bars often, the true answer is "Frequent", which is 18+.
- A person's own saves, visits, follows and plans can still show a bar.
- An event filed under Nightlife is hidden from unfiltered lists even when it is a plain concert, because the list has no finer kind.
- A bar our editors publish does not show on Trending.
- Collections are chosen by our team; no code keeps bars out of them.
- On the phone, Drinks and Night out now sit behind "More occasions".
- `/plans/{id}` on the web is 1.7 KB under the 300 KB limit.
- `packages/ranking` database tests needed `scripts/db-create.sh` run first; `scripts/db-start.sh` failed on this fresh machine. Not changed.

## For the merge session

`main` moved to stack-g (`1c6f4ed8b`) while this ran. Checked with a dry merge; not merged here. Two files clash:

- `STATUS.md`: keep both entries.
- `apps/web/app/(consumer)/events/page.tsx`: take main's `serverApi()` and `sharedServerApi()` lines, and keep this branch's filter: `value.events.filter((e) => (category ? e.category === category : !BAR_NIGHTS.includes(e.category)))`.

The store-age list needs no change for stack-g. Run the web events tests and the first-screen check on the result.

## What is left

For Nilay:
- The store name is "Plansy: Plan Your Night Out". It pulls against "going out in general". Left as it is; his call.
- The website now says Family and Culture are there from day one. It said "Later" before. Say so if that is wrong.
- The lawyer's question in the store file: do Google's Families rules reach ages 13 to 17 in Kenya?

For a later build: a planned "Bars and clubs" kind of thing to do (`docs/product/20-*`) must follow the same rule.

## Founder said

Nothing typed in this session.
