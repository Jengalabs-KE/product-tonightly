# 15. Ready-for-review run: cheap, from the 8 Dec reset

Written 7 Dec 2026 for Nilay ("I want the work done, do it cheaply and get the work done so Plansy is ready for review"). Starts after the weekly reset, Tue 8 Dec 18:00 EAT. Replaces the rest of `plan/14` sprint 2 until Nilay has reviewed.

## Goal

Nilay can open Plansy on his phone and review it: a **staging link** (web app, guest page, admin) and an **installable Android test build**, both on what is on `main`, with every finished branch landed and every screen checked by role. Nothing new is built until he has reviewed.

**Done means:**

1. Every pending branch from the 4 Dec hand-over is landed or listed with the one reason it is not.
2. Staging runs on `jenga-cloud` from `infra/staging` (free; seeded sign-in with any phone number, decision #44), reachable by Nilay through a free link that is not indexed.
3. An Android test build (APK) by a free route (local Gradle on the server or the EAS free tier, no paid account).
4. A check of every screen and role on staging, at phone size, light and dark, with screenshots, and a short "how to review" page for Nilay.
5. `STATUS.md`, `TRACKER.md` and this file updated; a Claude Doc "Plansy: ready for your review" with the link, the APK, what to try and what is known broken.

## Keep it cheap (rules for this run)

- **No new features.** Only land, fix, deploy, build, check.
- **Models:** Sonnet for merges, small fixes, deploys, builds and page checks; Haiku for status, tracker and the review doc; Opus only for one review round on a fix that touches logic (decision 144 cap: small 1, normal 2). **No Fable** in this run: the booking agent parts 2 and 3 and the security review (B39) wait until after Nilay's review.
- **At most 3 sessions at once** (not 10). Server first; cloud only if the server is full.
- **Tests:** diff-only (rule 11). One full database run on `main` at the end, on the server.
- **Usage:** stop launching at 60% of the new week; at 70% commit, push, update `STATUS.md` and stop. This keeps room for Transport OS and the rest of the week.
- Nothing paid (decision #40). Nothing sent to anyone. Never pkill; stop only own PIDs.

## Order

1. **Clear the merge seat.** On `jenga-cloud`, the Plansy merge seat lock (`~/Work/state/merge-seat/plansy/LOCK`, held since 4 Dec 13:15) belongs to a seat that has landed nothing since 5 Dec 00:17. Check its tmux window first; if no session is alive, end it cleanly and start one merge seat (Sonnet). Never delete a branch.
2. **Land what is ready**, one at a time, fast-forward only on `main`:
   - `pex25` after `supabase/tests/pex_city_pack_test.sql` passes on the server.
   - `pdes13` after a snapshot-update part fixes the 42 `ui-native` explore snapshot failures.
   - `pbp96`'s owed tracking migration, then `MIGRATION_PENDING=false`.
   - Fix rounds already running: `pbp36`, `pex33`, `pex43`, `pex44` (land each when its check says minors only).
   - Review-clean on the server, not yet on main (sprint sweep, 7 Dec): `pbp41b` (e6a40084), `plg3i` (25c8020b), `pui13` (604a5f63), `pex43` (8dff941f, check 2). Land each after a diff-only test run.
   - `pbp96m`: waits for sign-off; do not land before it.
3. **Small fixes (Sonnet, one Opus check each):**
   - `plskin` fix round 1 (4 majors).
   - `plg3c`: crew plans break when friends join by link.
   - `plsdemo`: 1 major and a migration number that clashes with `pbp32`'s; renumber, keep the demo data on staging only until Nilay says otherwise.
4. **Staging up** on `jenga-cloud` from `infra/staging` (`deploy.sh`, `test-staging.sh`), seeded with the Nairobi places and events already loaded, sign-in by any phone number. Link: a free tunnel or the server's own address, login-protected, not indexed.
5. **Android test build** from `apps/mobile` pointing at staging; put the APK where Nilay can download it on his phone (Drive "Claude Outbox" is fine).
6. **Check every screen × role** on staging (guest, organiser, crew member, venue, admin), phone size, light and dark (Sonnet page checks). Fix only what blocks a review; list the rest in `docs/OPEN-ITEMS.md`.
7. **Review pack for Nilay** (Haiku, Claude Doc): the link, the APK, 10 things to try (plan a night, vote as a guest, book, the night, Square up, Takes, Today feeds, Trending, Ask Tilly, admin claims), what is switched off (WhatsApp live, vendor data, social sources, booking agent parts 2–3), known issues, and the held decisions below with a recommended answer each.

## Held for Nilay (do not merge; put in the review pack)

| Item | Recommended answer |
| --- | --- |
| Escalated: `b44v` venue claims, `pdes12`, `plbplan`, `plg3x`, `plg47`, `plsblock` (and its migration rename) | One line each in the pack, read from the branch's last review |
| Store-review demo data | Staging only |
| Design audit docs (`oracle/plansy-design-audit-mac`) | Merge as docs, no code review |
| Invite card on the public link | "A friend invited you to …" (no first name on a public preview) |
| `pex18` last major fix with no independent check | One Opus check, then land |

## After Nilay's review

Booking agent parts 2 and 3 (Fable), the security review (B39, Fable), Tilly in 1:1 WhatsApp switched on with Meta's test number, and whatever his review asks for, in the order he sets.
