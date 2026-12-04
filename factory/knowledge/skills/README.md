# Skills: Plansy

An index of runbooks and how-tos already in this repo. Each row points at the file that holds the method. Do not paste the method twice. The methods below are written in the repo; this index does not claim each has been proven more than once.

| Skill | When to use it | File |
| --- | --- | --- |
| Start a session | At the start of any session in this repo | `CLAUDE.md`, then `HANDOFF.md`, then `STATUS.md` |
| Test lean before a push | Before every push (no GitHub Actions from agents) | `CLAUDE.md` rule 11: `pnpm turbo run lint typecheck test --filter='...[origin/main]'` |
| Run the app and the local database | To start the web app, the mobile app or the local Supabase stack | `README.md` ("Run it"), `supabase/README.md` |
| Database tests | After a change to `supabase/` or a package with database tests (on the server where Docker is) | `supabase/README.md`, `tests/README.md` |
| Check a page in a browser | To screenshot a page and see console errors, light and dark | `scripts/page-check.mjs` (usage line at the top of the file) |
| Review a build | After a builder hands over: self-check, review round, fix, repeat to the cap | `plan/06-testing-and-quality.md` section 4 |
| Say "ready" honestly | Before anyone says ready, done or live | `plan/06-testing-and-quality.md` sections 1 and 6 |
| Write a workstream brief | To start a new build workstream | `briefs/B01-skeleton-and-places-import.md` as the model; outlines in `plan/04-workstreams.md` |
| Daily curation | Every day from 1 Feb 2027, and when covering the desk | `ops/handbook/CURATOR-HANDBOOK.md` |
| Validate ops files | After editing anything under `ops/` | `ops/README.md` (`python3 ops/tools/opscheck.py validate`) |
| Source list and switches | To add or switch off a data source | `ops/sources/README.md`, `plan/10-cheap-discovery-plan.md` |
| Top-500 venue checks | To fill or check the venue checklist | `ops/venues/README.md` |
| Vendor data on, off and purge | To turn bought place and review data on or off, or purge it for a takedown | `services/vendor-import/README.md` |
| Handle a takedown | When anyone asks to remove or correct content (24 hours) | `docs/legal/05-takedown-policy.md`, `plan/03-ai-and-agents.md` section 11, `ops/handbook/CURATOR-HANDBOOK.md` section 5 |
| WhatsApp go-live | When the founder sets up Meta, numbers and templates | `services/whatsapp/GO-LIVE.md` |
| Run the discovery pipeline | To read, merge and score places and events | `services/discovery/README.md` |
| Admin console | To use the verification queue and takedown screens | `apps/admin/README.md` |
| Impact assessment | Before a new kind of personal-data processing | `docs/legal/dpia/README.md` |
| Check consent wording | When a screen asks for any consent | `docs/legal/07-consent-wording.md` |
| Use Prototype v2 | To build a screen to the approved look | `design/prototype-v2/README.md`, `design/prototype-v2/MOTION-AND-PLAY.md` |
| Read the old Respia record | Before designing a feature | `knowledge/README.md` |

Missing: `CLAUDE.md` names a `START-ON-SERVER.md` (the prompt to start build work on `jenga-cloud`). It is not in the repo at this commit. File a flag if you need it.
