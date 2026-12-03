# Hand-over: plnight2 rev1 (review, round 1)

Status: finished
Model and effort: opus, high

What I did: reviewed `oracle/plnight2` at 9c88e3d0 against main (merge base 12413b1a), and wrote `.review/plnight2-r1.md`. Report only, no fixes.

Result: 9 findings, no blockers, 1 major. Verdict: fix needed.
- The major: on the phone, tapping the crew's "Home safe" notification goes nowhere. The template links to `tonightly://plan/<id>/night`, a path the phone does not accept, because its night page is `/directions`. Fix: link to `/directions` and update the two tests that pin `/night`.
- Minors: the database tests changed by fix1 have never run; a member who said "out", or a tap before the night starts, still posts to the whole crew; the catalogue sends the type to WhatsApp, but the WhatsApp worker has no template for it; 7 merge conflicts with main (take the branch's side); the web night tests are outside `pnpm test`; the phone README is out of date.
- Lows: the vendor name in merge subjects and hand-overs; the web going-home ride links are never used.

What ran (count lines are in the report):
- Phone night tests: 7 files, 123 passed.
- Web night tests: 2 files, 72 passed.
- Web chat test: 6 passed.
- Notify unit tests: 2 files, 32 passed.
- Typecheck of mobile, web, api and notify: all pass.
- Not run: `apps/api/test/contract/night-homesafe.test.ts` and `services/notify/test/db/delivery.test.ts`. This box has no Postgres with PostGIS or pgvector, and I installed nothing.
- No CI was run.

Changed files: `.review/plnight2-r1.md` (new) and `.handover/plnight2-rev1.md`.

## Founder said

(nothing)
