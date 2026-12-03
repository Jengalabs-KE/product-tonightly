Status: finished
Model and effort I ran as: fable, medium

What I did:
- Finding 1 (major): `night_home_safe` is now a known notify type with words ("Home safe" / "<first name> got home safe."), and the night route puts the first name in the payload. The drain no longer marks these rows `failed: unknown type`.
- Minors 5, 3, 4 and 8 are done, each with tests (web chat "mine" rule; neutral 409 words; one "Check again" button; night card says "Your crew wasn't told.").
- Two database tests are written but not run here: this box has no Postgres server. The commands for the targeted check are under "Known limits".

Files changed:
- services/notify/src/catalogue.ts
- services/notify/src/templates.ts
- services/notify/README.md
- services/notify/test/config-catalogue.test.ts
- services/notify/test/templates.test.ts
- services/notify/test/db/delivery.test.ts
- apps/api/src/modules/night/routes.ts
- apps/api/test/contract/night-homesafe.test.ts
- apps/web/src/consumer/plan/Chat.tsx
- apps/web/src/consumer/plan/chatMine.ts (new)
- apps/web/src/consumer/test/chatMine.test.ts (new)
- apps/mobile/src/features/night/data/homeSafeTell.ts
- apps/mobile/src/features/night/screens/HomeSafe.tsx
- apps/mobile/src/features/night/screens/Night.tsx
- apps/mobile/src/features/night/__tests__/homesafe-errors.test.ts
- apps/mobile/src/features/night/__tests__/screens.test.tsx
- .handover/plnight2-fix1.md (new)

Wiring files touched: none

## Findings

| # | Change | Test name | Run here or left for the check |
|---|---|---|---|
| 1 | Catalogue row `night_home_safe`: plan-bound, base "plan", group "safety", live in locked, booking, booked and happened, WhatsApp "day_of", stale after 120 minutes, switchable, produced today. Label "A friend got home safe". `home_safe` untouched. | `config-catalogue.test.ts`: "the night route's queued type is known: a friend got home safe" | Run here: failed before, passes after |
| 1 | Template: title "Home safe", body "<first name> got home safe.", name from `payload.firstName` through `clean`, "Someone" when missing, link `tonightly://plan/<id>/night`. | `templates.test.ts`: "a friend got home safe: the first name from the payload, and a link to the plan's night page"; "…a missing name says Someone"; "…says no place, no time and nothing else about the person"; "a hostile first name cannot add a link or a phone number to the home-safe message"; "the reminder to the person who went home is unchanged"; plus the existing "every type has words" cases | Run here: the four new `night_home_safe` cases failed before, pass after |
| 1 | Route payload is `{ planId, memberId, firstName }`. Who is told and when is unchanged. | `apps/api/test/contract/night-homesafe.test.ts`: "queues one notification for each other member who is still in, and none for the sender" (payload check updated) | Written, NOT run: left for the check |
| 1 | A queued row is sent by the drain with the rendered words. | `services/notify/test/db/delivery.test.ts`: "drain sends a friend's home-safe news by push with the rendered words, not failed as an unknown type"; "a friend's home-safe news for a plan that was called off is dropped as stale, not sent" | Written, NOT run: left for the check |
| 1 | README lists the type as queued today by the night route. | none (doc) | n/a |
| 5 | Web chat: a line is "mine" only when `authorKind === "user"`. Rule in the new `chatMine.ts` (`isMine`, `authorLabel`). | `apps/web/src/consumer/test/chatMine.test.ts`: 6 cases, among them "my own 'is home safe' system line is not styled as a message I wrote" | Run here: pass |
| 3 | Phone: a 409 says "This plan isn't on right now." The outcome is renamed from "called-off" to "not-on". Route unchanged. | `homesafe-errors.test.ts`: "409 says the plan isn't on right now, and is not retried"; "the 409 words never say 'called off': the plan may have been opened again or have expired". `screens.test.tsx`: "409 on 'I'm home' says the plan isn't on right now (never 'called off'), and sends nothing more by itself" | Run here: pass |
| 4 | Phone: after a refusal the Home safe screen keeps one button, "Check again" (test id `check-again`). One route call per tap, no background retry after a refusal. The comment in `homeSafeTell.ts` now says this. | `screens.test.tsx`: "after a refusal 'Check again' stays, also when the screen is opened again, and each tap is one route call". `homesafe-errors.test.ts`: "asking again after a refusal is one route call, and a second refusal starts no retry"; "asking again with no connection forgets the refusal, so the plan waits for a connection and retries" | Run here: pass |
| 8 | Phone: the night card reads `homeSafeRefusal()` and says "You're home. Your crew wasn't told." | `screens.test.tsx`: "the night card says the crew wasn't told after a refusal, and 'not posted yet' only while it is still waiting" | Run here: pass |
| 2, 6, 7, 9, 10, 11 | Not for this part (as the brief says). | | |

Tests run and result:
- Setup: `pnpm install --frozen-lockfile`: packages installed, then ERR_PNPM_IGNORED_BUILDS (esbuild, sharp), as expected.
- Build: `pnpm turbo run build --filter=…` could not start any task on this box ("unable to spawn child process: Exec format error (os error 8)", twice). I built the same packages with `pnpm --filter "@tonightly/notify^..." --filter "@tonightly/api^..." --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." run build`: all "Done".
- services/notify `pnpm test`: pass. "Test Files 5 passed (5) / Tests 140 passed (140)". Before the fix, with the new tests: "Test Files 2 failed | 3 passed (5) / Tests 5 failed | 135 passed (140)".
- services/notify `pnpm typecheck`: pass (exit 0). `pnpm lint`: pass (exit 0).
- apps/api `pnpm typecheck`: pass (exit 0). `pnpm lint`: pass (exit 0).
- apps/web `pnpm test`: pass. "Test Files 14 passed (14) / Tests 145 passed (145)" (139 at the review, plus 6). `pnpm typecheck`: pass. `pnpm lint`: pass.
- apps/mobile `pnpm test`: pass. "Test Files 26 passed (26) / Tests 444 passed (444)" (439 at the review, plus 5). `pnpm typecheck`: pass. `pnpm lint`: pass.
- Database tests: not run (see Known limits). No CI was run.

Self-check against the brief:
- "`night_home_safe` is a known type: plan-bound, safety group, produced today": true. The new case in `config-catalogue.test.ts` checks `typeDef`, plan-bound, group, not `later`, the live states, stale time of 120 minutes or less, and that the settings list holds it. It failed before and passes now.
- "It has words for a lock screen that name the first name from the payload, within the length limits and brand rules": true. The new `templates.test.ts` cases pass, and the existing "short enough for a lock screen", "brand rules", "deep links" and "payload fields the template does not use never show" cases now cover the type too (they loop over the catalogue) and pass.
- "A missing first name says 'Someone'; a name carrying a link or a phone number is cut": true. Cases "a missing name says Someone" and "a hostile first name cannot add a link or a phone number to the home-safe message" pass.
- "The route's notification payload carries `firstName` beside `planId` and `memberId`, and who is told is unchanged": the code does this (one line changed in the insert; the `where` clause is untouched), and typecheck and lint pass. The test is updated but not run here: named for the targeted check.
- "A queued `night_home_safe` row is sent by the drain, not failed": the unit tests show the two things the drain needs (a catalogue row and a template). The database test that shows the drain itself is written but not run here: named for the targeted check.
- "The reminder type `home_safe` is unchanged": true. Its catalogue row and template are not edited. The existing `home_safe` cases in `policy.test.ts` and `templates.test.ts` pass, and two new checks pin its label, switches and words.
- "Each minor you did has its own test, named in the hand-over": true, see the table.
- "No file outside the list changed": true. `git diff --stat 46683d83b HEAD` shows the 17 files listed above, all inside the brief's list.
- "The hand-over says `Status: finished` and is pushed": this file, pushed with the last commit.

Known limits:
- The two database tests were not run. This box has the `psql` client only: no Postgres server, and the migrations need PostGIS and pgvector. I started no container and installed nothing. For the targeted check on the server:
  - in `services/notify`: `pnpm test:db` (new cases in `test/db/delivery.test.ts`: "drain sends a friend's home-safe news by push with the rendered words, not failed as an unknown type" and "a friend's home-safe news for a plan that was called off is dropped as stale, not sent");
  - in `apps/api`: `pnpm exec vitest run test/contract/night-homesafe.test.ts` (7 cases; the payload check is the changed one).
- The drain test expects class "tonight" at 00:40 for a plan that started at 20:00 the evening before (the config's 12 hours after the start). I took this from the existing "tonight's Plan at 23:30" case and the policy tests, but it has not run. If only that one field is wrong, the send itself is still shown by `state: "sent"` and the content.
- Quiet hours: a home-safe tap made more than 12 hours after the plan's start, between 23:00 and 09:00, is held until 09:00 and then dropped as stale (120 minutes). That is the intended "useless the next morning" rule; the chat line is still there.
- Rows queued before this change carry no `firstName`. They now go out as "Someone got home safe." instead of failing.
- The settings screen now lists one more switch under safety: "A friend got home safe". It comes from the catalogue, so no client change is needed.
- `pnpm turbo` does not start tasks on this cloud box (see Tests run). The lean turbo check from the repo rules could not be run here in that form; I ran the same lint, typecheck and test commands in each of the four packages.

What is left or risky:
- WhatsApp fallback does not carry this message yet. The catalogue row says `whatsapp: "day_of"` as the brief asks, but the WhatsApp worker in `apps/api/src/modules/whatsapp/jobs.ts` (line 77, not in my file list) refuses every type except `plan_locked` and `plan_reminder` with "no WhatsApp template for <type>". So a member whose phone takes no push is not told on WhatsApp; push works. Exact change needed there: accept `night_home_safe`, with an approved Meta template (for example `home_safe_news`: "{{1}} got home safe."), and add it to the list in `services/notify/README.md` line 37. A Meta template needs Nilay's account, which does not exist yet.
- `apps/mobile/src/features/night/README.md` (not in my file list) still describes only "Try again now" (line 68). Exact change: add that after a refusal (409, 403 or 404) the button reads "Check again", makes one route call per tap, and starts no background retry; and that a 409 says "This plan isn't on right now."
- Finding 3 is fixed with neutral words only. The phone still cannot tell "called off" from "opened again" or "expired": that needs a distinct error code from the route, which the brief said not to change.
- Findings 2, 6, 7, 9, 10 and 11 are open, as the brief says.

## Founder said
nothing
