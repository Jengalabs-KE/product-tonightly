# 06. Testing and quality

Version 1, 29 Nov 2026.

## 1. The one rule above the rest: ready means verified

Nobody (agent or person) says "ready", "done" or "live" until it has been checked:

1. **On the link the founder uses.** The staging web link, and the test build on his phone. Not localhost, not a simulator screenshot alone, not "tests pass".
2. **For every screen and every role** the change touches (matrix in section 6).
3. **To his standard:** clean, polished, on brand, light and dark, no placeholder text, no dead buttons, real-looking made-up data.
4. **With proof:** a screenshot or short recording per screen, filed in `plan/readiness/`, and the exact link and build number.

Words to use before that point: "built", "pushed", "in review", "merged, not yet verified on staging".

Two more habits from earlier projects:

- **Never tap a primary button on a live link during a review** if it can send, book, pay or publish. Use the fixture environment for those shots. On staging, bookings go to the fake venues and payments to the sandbox.
- **Test after changes land.** Do not spend review time on a screen a pending branch is about to change. Hold it, note it, test it after the merge.

## 2. Test layers

| Layer | What | Tool | Where it runs | When |
| --- | --- | --- | --- | --- |
| Unit | Pure logic: Huddle engine, Square up maths, ranking scores, confidence, de-dup, state machines, limits | Vitest (TypeScript), pytest (Python) | Everywhere | Every commit |
| Property | Fairness never breaks hard limits; scores stay in 0–1; Square up shares always sum to the bill; state machines never reach a state with no exit | Property tests | CI | Every commit |
| Contract | Every API endpoint matches `packages/contracts`; the apps' client matches too | Schema tests | CI | Every commit |
| Database policy | For each table, each wrong role tries to read and write, and fails | SQL tests against a throwaway database | CI, server | Every migration |
| Integration | API + worker + database + fake providers: a whole Plan; a whole booking; a takedown; a purge; account deletion | Vitest with a real local database | Server, CI | Every merge |
| Component | UI kit components and screens with mocked data, light and dark | Testing library, snapshot tests | Cloud, CI | Every commit |
| End to end, mobile | Flows F-1 to F-9 on the iOS simulator and an Android emulator | **Maestro** | Mac | Every merge train; before every build |
| End to end, web | Consumer flows, the guest vote page on a throttled phone profile, venue page, admin console | **Playwright** | Server, CI | Every merge train |
| Eval sets | Tilly's suites in `03`, section 6 | The eval runner | CI on fixtures every merge; live weekly under a $5 cap | |
| Booking sandbox | 40 scripted fake venues over the gateway simulator, with time travel for timers | `tests/fake-venues` | Server, CI | Every change to booking, gateway or agents |
| Payments sandbox | Every rule D1–D12 and every refund row against the mock, then the Daraja sandbox | `services/payments` tests | Cloud, then server | Every change to payments |
| Data quality | Import counts by category; duplicate rate; share of places with hours; opt-out check; no personal data scan | Checks in the pipeline | Server | Every import and nightly |
| Accessibility | Labels, contrast, text scaling, focus order | Automated checks plus a manual pass per flow | CI, Mac | Every merge train |
| Performance | App size, cold start, list scrolling, guest page weight, API p95, slow queries | Measured scripts | Mac, server | Weekly from M3 |
| Security | The review in B39; the injection suite; a secret scan | Mixed | Mac, CI | Every merge (scan); at M3 and before launch (review) |
| Drills | Vendor purge; takedown inside the clock; restore from backup; budget breaker; WhatsApp number off; model provider off | Runbooks | Staging | Before the beta and before launch |

### Test data

- `packages/fixtures` is the only source: about 300 made-up venues, 150 events, 30 people, 6 Crews, Plans at every stage, posters, pages, venue replies.
- Names of people and venues are invented. Phone numbers come from a reserved fake range. **No real person's data, ever.**
- Open place data (Overture, OpenStreetMap) may be used on staging; it is public business data.
- Tests that call the model use recorded fixtures by default, so they are free and repeatable.

## 3. Quality bars

A workstream is not done, and a release does not go out, below these.

### Code

| Bar | Target |
| --- | --- |
| `pnpm check` (lint, types, tests) and Python tests | Green. No skipped tests without a dated reason |
| Types | Strict mode; no untyped escape hatches in rule code (engine, payments, booking, policies) |
| Coverage of rule code (engine, state machines, payments, confidence, limits) | 90% of branches |
| Coverage elsewhere | No number; every bug fix adds a test |
| Secrets in git | Zero (scan in CI) |
| Personal data in git | Zero |
| Mentions of provider or assistant brand names in code, comments, screens, commits | Zero (a check in CI) |

### Product

| Bar | Target | Source |
| --- | --- | --- |
| Crash-free sessions | 99.5% | `docs/product/13` |
| App download size | Under 40 MB | Same |
| First screen on a mid-range Android on 3G | Under 3 seconds | Same |
| Guest vote page first load | Under 300 KB; votes cast within 60 seconds of opening the link | `docs/product/04` |
| Ask, from our data | Under 3 seconds | `docs/product/17` |
| Ask, with live web | Under 15 seconds, first cards at once | Same |
| Search and feeds, server time p95 | Under 300 ms | `01` |
| Private data on a shared screen | Never. Tested | `docs/product/11` |
| Every listing card | Shows source and "checked" time | `docs/product/16` |
| Contrast | AA in light and dark | `brand/tokens.json` |
| Copy | Sentence case, brand voice, no placeholder text | `brand/BRAND.md` |

### Tilly and the hub

| Bar | Target |
| --- | --- |
| Invented places or events | 0 |
| Hard-limit violations | 0 |
| Sends or payments without an approval | 0 |
| Successful prompt injections in the suite | 0 |
| Private-data leaks in group outputs | 0 |
| "Confirmed" bookings that were truly confirmed | 99% |
| Off-topic refused on WhatsApp | 98% |
| Extraction accuracy on date, time and venue | 95% |
| Listing correction rate after human check | Under 2 per 100 (beta), from `docs/business/04` |
| Takedowns inside 24 hours | 100% |
| Cost per monthly user (Tilly) | Under $0.10 planning; hard alarm at $0.15 |

## 4. The review loop

1. **Self-check.** The builder runs the tests, opens what it built (preview port or gallery), and looks at it. For screens: light and dark, small phone, long text, empty state, error state.
2. **Review round.** A different session reviews the diff against the outline in `04`, the product docs and this file. Findings are graded:

| Grade | Meaning | Examples |
| --- | --- | --- |
| Blocker | Breaks a hard rule, loses or leaks data, or the flow cannot finish | A send without an approval; another member's budget visible; sign-in fails |
| Major | A promised behaviour is wrong or missing, or a quality bar is missed | Wrong timer; a missing state; contrast fails; test gap in rule code |
| Minor | Polish that does not change behaviour | Spacing, wording, naming |

3. **Fix.** Blockers and majors are fixed. Minors go to the open items list with an owner.
4. **Repeat** until a round finds no blocker or major. Caps: small 1, normal 2, large 3, high-risk 4 (set per workstream in `04`). If the cap is reached with majors still open, the lead decides: split the work, or ask the architect.
5. **Model for reviews:** Opus for logic and design; Sonnet for checks (links, copy, screenshots against the checklist); Fable for B08, B23, B27, B29 and B39.
6. **Design reviews** are separate from code reviews: a design-lead pass against the `design/` prototype and the taste rules (clean, polished, colour, badges, illustrations), then the founder's taste check on the Mac.
7. **After merge:** the integrator verifies on staging (section 1). Only then does the tracker say Merged and the status say verified.

Each builder, editor and researcher launch follows the agency playbook for with-and-without tests where it applies.

## 5. CI

| Job | Trigger | Budget |
| --- | --- | --- |
| Lint, types, unit, property, contract tests | Every push | Under 6 minutes |
| Python tests | Pushes touching `services/discovery`, `ingest`, `vendor-import`, `warehouse` | Under 4 minutes |
| Policy tests on a throwaway database | Pushes touching `supabase/` or `apps/api` | Under 5 minutes |
| Fixture evals and the booking sandbox | Pushes touching `services/agents`, `services/whatsapp`, prompts | Under 8 minutes |
| Playwright smoke (guest vote flow) | Every merge to `main` | Under 8 minutes |
| Secret scan, brand-name check, personal-data patterns | Every push | Under 1 minute |
| Full Playwright and the nightly eval run | Nightly, on the server (not on hosted runners) | Free |
| Maestro | On the Mac, at every merge train | — |

Only Linux hosted runners are used; phone builds go through the build service. Path filters and caching keep usage inside the free allowance (`08`). Heavy suites run on the server at night.

## 6. The readiness matrix (used by B41 and at every milestone)

Roles: **signed-out guest**, **web guest in a Plan**, **member**, **organiser**, **host of a party**, **venue staff**, **curator**, **moderator**, **ops**, **founder (admin)**.

For each row: checked on the staging link in a desktop browser and a phone browser, and in the iOS and Android test builds where the screen exists; in light and dark; with a screenshot; by a checker that did not build it.

| Area | Screens (`docs/product/11`) | Roles that must be checked |
| --- | --- | --- |
| First open, sign-in, onboarding | 1–7 | Signed-out guest, member |
| Tonight home and Ask | 8, 9, 20 | Signed-out guest, member |
| Explore, search, map, feeds, Right Now | 10–15 | Signed-out guest, member |
| Place, menu, Takes list, event page | 16–19 | Signed-out guest, member, venue staff (own place) |
| New Plan and invite | 21, 22 | Organiser |
| Plan home, availability, private needs, pitch, vote, swipe | 23–28 | Organiser, member, web guest. **Check that no private answer shows to another role** |
| Deciding, It's on, booking, re-plan | 29–32 | Organiser, member, web guest |
| The night: plan card, Square up, home safe | 33–35 | Organiser, member, web guest (plan card) |
| Take composer | 36 | Member |
| Party: host, page, invite | 37–39 | Host, web guest |
| Profile, saves, Crews, Activity | 40–43 | Member; another member viewing (privacy settings on and off) |
| Settings, privacy, data rights | 44, 45 | Member (export and delete on a fixture account) |
| Submit, report | 46, 47 | Member, signed-out guest |
| Web guest pages | W1–W4 | Web guest on a throttled low-end phone |
| Venue page | V1–V8 | Venue staff; a member trying the venue URLs (must be refused) |
| Admin console | X1–X11 | Curator, moderator, ops, founder; a member trying the admin URL (must be refused) |
| WhatsApp flows | F-12 | A team phone as a user; a team phone as a venue |
| Landing site | `apps/site` | Signed-out visitor |

Flow checks by hand, once each, end to end: F-1 to F-12, plus: takedown inside the clock; vendor purge; the budget breaker tripping; a booking with a silent venue; a booking with a counter-offer; a guest joining after the lock; "can't make it" at each stage; going offline mid-vote.

A milestone passes when the matrix has no blocker or major open, the founder has walked the core loop himself on his own phone, and he says yes.

## 7. Launch checklist (M9)

| # | Item | Owner |
| --- | --- | --- |
| 1 | Readiness matrix clean on production builds | B41 |
| 2 | Eval pass marks met on the live provider | B28, B29 |
| 3 | Security review: no blocker or major open | B39 |
| 4 | Backups on; restore drill done in the last 30 days | B35 |
| 5 | Budget caps set for launch; alerts reach the founder's phone | B35 |
| 6 | Takedown and purge drills done in the last 30 days | B26, B27 |
| 7 | WhatsApp: templates approved, written use-case confirmation on file, spare number ready | Founder, B22 |
| 8 | Legal: lawyer's notes closed; regulator registration filed; privacy notice and terms live; founder's risk acceptance signed and filed outside git | Founder, B37 |
| 9 | Vendor review text switched as decided for public launch | Founder, B27 |
| 10 | Stores: both apps approved; age rating right; reviewer notes current | B36 |
| 11 | Hub: coverage sample at 90% for central Nairobi; 500 venues hand-checked; error rate under 2 per 100 | Curator, B38 |
| 12 | Booking desk rota for the launch weekend | Founder |
| 13 | Rollback tested; on-call for the weekend named | B35 |
| 14 | Founder's yes | Founder |
