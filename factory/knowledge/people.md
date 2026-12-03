# People: Plansy

Roles only. No phone numbers, emails or personal details. The repo's own files name the founder; this brain uses the role. For who does what in the build, the live record is `TRACKER.md`.

| Role | Owns | Approves | Ask them about |
| --- | --- | --- | --- |
| Founder (of Jenga Labs) | Every product, money and account decision; the taste check on how things look | Anything bought, signed up for or registered; changes to `DECISIONS.md`; merges to `main` (on the founder's Mac); the look of screens | Choices not yet in `DECISIONS.md`; spending; accounts (Meta, Apple, Google Play, M-Pesa, domain, trademark) |
| Mac orchestrator | Merging reviewed branches into `main`; `TRACKER.md` and `MERGE-QUEUE.md` | Merge order and readiness to merge | Where a branch stands; merge conflicts |
| Server orchestrator (`jenga-cloud`) | Visible build sessions on the server; reviews and database tests on the server | Branches "ready to merge" in `MERGE-QUEUE.md` | Server runs, heavy tests, review status |
| Builder session | One workstream brief in `briefs/`, in its own folder and branch | Nothing; it hands over to a reviewer | The brief it was given; its hand-over |
| Reviewer session | An independent review of a builder's diff against `plan/04-workstreams.md`, the product docs and `plan/06-testing-and-quality.md` | Nothing; it grades findings (blocker, major, minor) | What a review found |
| Integrator | Checking a merged change on staging before the tracker says "Merged" | "Verified" status | Staging checks (`plan/06-testing-and-quality.md` section 1) |
| Design lead | The design pass against the prototype and the taste rules | Design review (separate from code review) | Look, motion, kits (`design/prototype-v2/`) |
| Curator (part-time from 1 Feb 2027) | The daily check that every place and event a group sees is true, fresh and credited; takedowns | Items in the verification queue; the top-500 venue checks | `ops/handbook/CURATOR-HANDBOOK.md` |
| Desk | Covering the queue and takedowns when the curator is away; hand-run booking and Plan-group tests | Queue items and takedowns on cover days | Booking by hand in the beta; urgent takedowns |
| Venue lead | Venue calls and WhatsApp opt-in for the first 20 venues, with the founder | Venue opt-ins | Venue outreach (`ops/messages/`, `ops/partners/`) |
| Kenyan advocate (outside, hired by the founder) | The legal review of `docs/legal/` and the ODPC registration | Legal wording and consent text before public launch | Kenya Data Protection Act 2019 questions (`docs/legal/README.md`) |
| Architect | Technical calls when a review cap is reached with majors open | The split or the way forward on a stuck workstream | Technical risks (`plan/07-risks-and-decisions.md`) |

Sources: `CLAUDE.md` (where work happens), `TRACKER.md`, `MERGE-QUEUE.md`, `plan/06-testing-and-quality.md` section 4, `ops/README.md`, `docs/legal/README.md`. Roles not named in those files are not listed.
