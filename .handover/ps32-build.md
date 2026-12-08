Status: finished
Model and effort I ran as: Opus, medium
What I did: Wrote docs/product/23 (review integrity, photo consent, the Takes photo consent field spec for P2 2.4, an enforcement table checked against the code, open questions). Added the index row. Added matching lines to the venue terms, community rules and consent wording (new C-PHO v1), keeping each draft's status and style.
Files changed: docs/product/23-review-integrity-and-photo-consent.md (new), docs/product/00-INDEX.md, docs/legal/03-venue-terms.md, docs/legal/04-community-rules.md, docs/legal/07-consent-wording.md, .handover/ps32-build.md
Wiring files touched: docs/product/00-INDEX.md (one row)
Tests run and result:
- git diff --name-only origin/main...HEAD: pass (only the listed files plus the hand-over)
- grep -n -i "paid" docs/product/23-...: pass
- grep -n -i -E "credit|takedown|identifiable" docs/product/23-...: pass
- grep -n -i "consent field" docs/product/23-...: pass (heading, status line with default `unset` and "Not built yet", table row P4)
- grep -n "23-review-integrity" docs/product/00-INDEX.md: pass
- git diff --stat origin/main...HEAD -- docs/legal: pass (03, 04, 07)
- No code, so no suite, typecheck or build (per brief)
Self-check against the brief:
- Paid placement and money never change which Takes or reviews show: yes, section 1 (rule plus a case table: venue plans, promoted cards, deals, creator payments, gifts, venue removal asks, our staff, what is allowed).
- Venue photo credit and takedown, no identifiable people without consent, removal on request: yes, sections 2.2 to 2.4 (identifiable defined; children, staff, crowds; discovery and vendor data; removal on request, author delete, account delete).
- Takes photo consent field with default, marked not built: yes, section 3 (`take_media.people_consent`: `no_people`, `people_agreed`, `unset` default; author sets; `unset` shown only to the author; existing rows migrate to `unset`).
- Index lists the new document: yes.
- Venue terms, community rules, consent wording carry the matching rule: yes.
- No code, migration or workflow changed: yes.
- Hand-over says finished and is pushed: yes.
Known limits:
- Enforcement table claims are from reading the code on 8 Dec 2026, not from running tests. R1 and R2 ("by design only") rest on the Takes list ordering by time and weights coming from services/trust; no test proves them yet.
- P7: account deletion with keep_takes queues the user's whole Storage folder while take_media rows of kept Takes stay; I did not run the database test to see what a reader then gets. The rule says photos go with the account; the fix is listed for 2.4 or a deletion fix.
- The venue photo route exists only as a web mock (apps/web/app/(venue)/_mock); no API route yet.
- No tests added under tests/** (writing only; the tests are named in the table for 2.4).
What is left or risky:
- plan/17 T2 ("venue websites' own images, credited, removed on request") reads as use-first; docs/product/08 says venue site only with consent. Doc 23 follows 08 and asks Nilay (open question 1). If Nilay picks the T2 reading, 08 needs an edit (owned by ps04, not touched here).
- DECISIONS.md may want a line recording the T32 rule and the consent field default (ps04 owns it; not touched).
- P2 2.4 must build: `people_consent` column and API field, the `unset` read rule, the migration, a `take_photo` report target, the venue photo route with credit, and the tests named in section 4.
- Advocate questions 2 to 4 in doc 23 (author's statement as consent, legal basis, staff in venue photos).
Blocked on (only if blocked): n/a

## Founder said
nothing
