# ops/: seed content and ops set-up (B38)

**Goal:** the hub looks alive on day one of the closed beta (Mon 1 Mar 2027). The curator does the checking; this folder holds the tools and first drafts (plan/04, B38).

**Done by 28 Feb:** 500 venues hand-checked, 12 collections live, the 2027 recurring table filled, 20 venues opted in to WhatsApp booking.

## What is here

| Folder | What | Start with |
| --- | --- | --- |
| `handbook/` | Curator handbook: daily routine, the admin console, what to check, takedowns within 24 hours | `CURATOR-HANDBOOK.md` |
| `venues/` | Top-500 checklist format, the candidate query (our own open data only), quotas and weekly targets | `README.md` |
| `collections/` | The 12 curated collections: definitions and selection rules (no venue picks) | `README.md`, `collections.toml` |
| `events/` | The 2027 recurring-events table: 49 rows, each with a source link and a confidence mark | `README.md`, `recurring-2027.csv` |
| `sources/` | Source list with risk tiers, schedules and switches (founder's-risk options all off); business-event sources; 30 hashtags | `README.md` |
| `accounts/` | Instagram business-account list format (Business Discovery, and the hand-read watch list until then) | `README.md` |
| `partners/` | Partner hotel targets, offer record format, outreach message | `README.md` |
| `messages/` | "You're on Plansy, claim it free" drafts and the venue check-call script | `claim-it-free.md` |
| `tools/` | `opscheck.py` (standard library only) and its tests | below |

## Tools

```bash
python3 ops/tools/opscheck.py validate            # every ops file: columns, values, dates, links, no personal data
python3 -m unittest discover -s ops/tools/tests   # 16 tests
```

Other commands: `checklist`, `progress`, `collections`, `due`, `series`, `offers` (see the handbook, section 6). Nothing writes to the database or calls the web.

## Rules this folder keeps

- Repo rule 1 and `plan/10`: free lawful sources first; founder's-risk sources listed but **off**; nothing that gets around a block, login or CAPTCHA.
- Repo rule 2: no personal data. Business facts only, with sources. `validate` refuses phone- and email-shaped text.
- Rule 3: nothing bought or signed up for. Steps that need an account are the founder's (plan/10 section 13).
- No venue picks except from our own open data (Overture, OSM) through `venues/select-candidates.sql`, run against the database.

## Asks for other owners

1. **B21 (admin console):** a bulk import for the recurring table (`opscheck.py series` prints `series.save` field sets) and for curated collections. Until then the curator types them in.
2. **B21:** a CSV export of places with check fields, so the checklist can be filled from the console rather than by hand.
3. **B26 (discovery):** read `sources/sources.csv` switches and `accounts/instagram-business-accounts.csv` (active, reachable rows) when the Business Discovery adapter is built.
4. **Integrator:** run `python3 -m unittest discover -s ops/tools/tests` in CI (it takes under a second).

## Risks

| Risk | What we do |
| --- | --- |
| 400 checks in February (about 17 hours a week) crowd out the queue | Founder and desk do the first 100 in January; the founder or venue lead takes calls if week 1 of February slips (`progress` exits 1 when behind) |
| Most 2027 dates are patterns, not announcements | The app shows "Expected in <month>"; `due` tells the curator when to look; Monday routine |
| Meta approval is late, so the account list stays hand-read | The watch list, posters and submissions carry the beta (integration workarounds, section 3) |
| Hotel offers go stale | No end date, no listing; weekly `offers` check |
