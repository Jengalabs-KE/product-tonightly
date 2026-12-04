# pex32 chk2 hand-over

Status: finished
Model: opus, effort: high
Branch: claude/pex32-chk2-a1-8wnvnw (from origin/oracle/pex32 at dd776988)

What I did: a targeted check of the fix2 diff (`git diff bc2330fc f1ec276d`) against round 2 finding 1. The report is in `.review/pex32-c2.md`.

Result:
- Finding 1 is fixed. Every form it names is refused at both doors (`ranking.affinity_item` and `replace_affinity`), for the organiser, the title, the place and the shared tag.
- Each new database case fails on a copy of the database with the pre-fix matcher and list (24 failed, 47 passed), and passes with the fix.
- Nothing caught before is lost. Matching is still whole-word. Rights are unchanged.
- New: 1 major (Swahili wa- plurals and m- singulars of the other listed groups, and Jaluo/Joluo, are still learned; the fix added only the six examples the finding named), 1 minor (joined or dated hashtags, "Iddi", "Deaf", "Autistic", "Mental Wellness"), 1 low (no test pins `affinity_item` on its own).

Tests:
- unit: 34 passed
- database: 71 passed
- pgTAP: 149 ok, PASS

All tests ran on a scratch PostgreSQL 16 in this session: port 5186, database tonightly_b25_chk2, pgvector 0.8.0 built from source, and a Vault stand-in.

Files changed: `.review/pex32-c2.md`, `.handover/pex32-chk2.md`. Nothing else changed.

## Founder said

nothing
