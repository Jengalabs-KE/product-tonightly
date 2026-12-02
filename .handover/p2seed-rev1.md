# Hand-over: p2seed rev1 (review round 1)

Status: finished
Model: opus (Opus 5.5), effort: high

What I did: reviewed `oracle/p2seed` against `main` (3b27c12) to the spec "staging seeded sign-in switch, off by default, refused in production". Report: `.review/p2seed-r1.md`.

Result: 6 findings, 0 blockers, 0 majors (4 minor, 2 low). Tests: pass. Verdict: minors only. Attacks: 24, attacks that worked: 0.

Tests I ran (cloud container, local Supabase database in Docker):
- API typecheck: pass. API lint: pass.
- API full suite: `Test Files 20 passed (20)`, `Tests 208 passed (208)`.

For Nilay: finding 1. With the switch on, anyone who can reach the staging API can sign in as any existing staging account by its number, staff and founder accounts included, and staging does not demand the staff gateway secret. Decision 44 allows "any phone number", so whether staff accounts should keep the code step is your call.

Changed because of the founder: nothing (he said nothing in this session).

## Founder said

(nothing)
