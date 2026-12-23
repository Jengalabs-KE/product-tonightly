# pf22-fix1: report and claim links, fix round

Status: finished

- Model: the one the brief set (not spelled out here, because the brief also says to name no vendor or tool). Effort: medium.
- Branch: the one this session was assigned. It holds the pf22 build, today's main, the review and the fixes. No pull request. Nothing pushed anywhere else.
- The assigned branch name breaks the repository's own branch naming rule (CLAUDE.md, decision 146). Rename it or land the commits under another name.
- Merge of main: two conflicts, not one. `data-rules.ts`: kept both imports. `apps/web/app/(consumer)/_lib/u1/fixture.ts`: took main's one-line re-export, and moved pf22's made-up ticket link into `packages/contracts/src/u1-fixture.ts`.
- New migration: `20261222190000_pf22_reports_system_index.sql`. It goes out with the API, because the API's `on conflict` must match the new index.
- New paid services, sign-ups, sends, deploys or real people: none.

## How each was closed

| # | Finding | What changed | Test |
|---|---|---|---|
| 1 | Two reporters could not both delete their accounts | The "one open system report" index now covers only reports the system files (`source in ('auto','pattern')`), and the API's `on conflict` says the same. The review suggested `<> 'user'`; this also covers venue reports, which have a person behind them. | API: two people report one place, both delete in the nightly job. It fails without the migration and passes with it. |
| 2 | A safety report was dropped after an earlier report was decided | A safety concern is only a repeat of an open report or a recent safety report. Other repeats of a decided report answer `checked: true`, and web and phone say "We checked your last report on this page". | API, web, phone |
| 3 | Staff screen did not put safety first and stopped at 200 silently | Harm, legal and safety reports are listed first, then the rest, each by first look, due time and age. A Due column, the true total in the heading, and "showing the first 200 of N". | Admin unit test with 249 older reports. Both queries also run once against the local database. |
| 4 | Booking page 300.2 KB of 300 | `fillPath` moved to `packages/contracts/src/fill-path.ts`. Importing it from `routes.ts` had put the whole route table on that page. Now **267.7 KB**. The limit is unchanged. | `first-screen-check.mjs` |
| 5 | Safety lost when sent at the same moment | A lock per person and listing handles them one at a time. | API |
| 6 | Later details lost | New notes are added to the open report (500 characters; a safety note is kept whole first), a different fact is written as "Also: It has closed.", and the signal is written. | API |
| 7 | A long link used up the day's claims | The contract measures the cleaned link. | contracts, API |
| 8 | A zero character gave a 500 | Control characters and text-direction marks are removed from notes. | contracts, API |
| 9 | Personal-details warning gone | Back on phone, added on web. | web, phone |
| 10 | "so our team can ask you about it" | Now "Sign in to report a problem." | web |
| 11 | Old API showed "No such endpoint." | The web says "We couldn't send this yet. Nothing was sent." | web |
| 12 | Claims page said "owner" | "owner or manager on Plansy, as they asked". | none: words only |
| 15 | Two looser ticket checks | Guest plan page and search-engine data use `webLink`. It now also refuses `.local` and `.internal`. | web, contracts. The guest plan page has no new test of its own. |
| 17 | Two lines disagreed | "Tickets are sold on the seller's page, not by Plansy." | web snapshot |

Left from the minors: only one part of 15. `webLink` still accepts a public name that points at this machine, such as `127.0.0.1.nip.io`. Refusing those needs a name lookup.

## Open items (older rules or another service)

- **13.** `private.admin_claim_decide` lets a suspended claimant be approved, and a curator approve their own claim. No warning is shown.
- **14.** Policy `venue_claims_read` lets a verified owner read other people's claims on the same place.
- **16.** `services/discovery/src/discovery/monitor.py` counts every `field_reports` row against the week's new listings, so one account can raise the bar for automatic publishing. One report also stops an automatic merge of a duplicate place for 12 months. **This round writes a few more rows** (a safety concern on an open report, and a new fact in a repeat), still at most one per person, listing and claim in 30 days. Fix: count people, not rows. The route summary "nothing changes by itself" is not quite true until then.

## Tests run

The database stack and the tests ran in this session, with made-up data.

```
packages/contracts (all)          Test Files  22 passed (22)     Tests  315 passed (315)
apps/api listings.test            Test Files  1 passed (1)       Tests  23 passed (23)
apps/api listings, route-table,
  privacy                         Test Files  3 passed (3)       Tests  46 passed (46)
apps/api takes (moderation,
  text-hold, takes)               Test Files  3 passed (3)       Tests  84 passed (84)
apps/web (all)                    Test Files  107 passed (107)   Tests  1787 passed (1787)
apps/web first-screen check       58 measured, booking 267.7 KB of 300.0 KB    Budget kept.
apps/web e2e f03-report-claim     8 passed (desktop and low-end phone)
apps/admin unit                   Test Files  10 passed (10)     Tests  95 passed (95)
apps/admin claims unit            Test Files  2 passed (2)       Tests  42 passed (42)
apps/admin db                     Test Files  8 passed (8)       Tests  148 passed (148)
apps/mobile (all)                 Test Files  1 failed | 113 passed (114)   Tests  1 failed | 1826 passed | 2 skipped (1829)
apps/mobile seen.test alone       Test Files  1 passed (1)       Tests  19 passed (19)
```

- The phone failure is `seen.test.tsx` ("shows who sent it"). This branch does not touch it. The review saw the same: it fails in a full run and passes alone.
- Typecheck: contracts, api, web, admin and mobile all exit 0. Lint of the changed files: clean.
- The browser test used the pre-installed Chromium through a temporary config, removed afterwards.
- Not run: `services/notify`, the discovery service, the other browser tests, the admin browser tests, the phone app on a device. The moderation page was not looked at in a browser.

## Done when

- Start from the build branch, merge main, keep both imports: yes (plus the second conflict above).
- Review read and copied to `.review/pf22-r1.md`: yes.
- Major 1, migration numbered 20261222190000 with a two-reporter nightly deletion test: yes.
- Major 2: yes. Major 3: yes. Major 4, about 1 KB or more off, limit not raised: yes, 32.5 KB.
- Minors 5 to 12, 15, 17: yes, with the one part of 15 above left.
- 13, 14, 16 listed as open: yes.
- Each fix has a test: yes, except 12 (words only) and the guest plan page half of 15.
- Contracts, API, web, admin and phone tests, typecheck, first-screen check: run, counts above.

## Known limits

- A report note holds 500 characters. When the old and new details do not both fit, the less urgent one is cut.
- Adding to an open report does not count towards the 10 reports a day. The route's ordinary write limit applies.

## What is left

A fresh review of this round, then landing. No Founder messages were typed in this session.
