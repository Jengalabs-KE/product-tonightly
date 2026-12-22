# pf20-fix2

Status: started (final test run in progress)

Model and effort: as set in the brief (effort medium).

Branch `claude/pf20-fix2-ygybux`: the pf20-fix1 branch, with `main` merged in, then the fixes. The review is copied to `.review/pf20-fix1-r1.md`.

## How each finding was closed

| Finding | What changed | Test |
| --- | --- | --- |
| 1 major: phone gate | `shell/storeBuild.ts`: made-up content shows only in a dev build or with `EXPO_PUBLIC_PREVIEW_BUILD` exactly `1`. Missing or misspelt means blocked. `EXPO_PUBLIC_STORE_BUILD=1` still always blocks. Marker set in `eas.json` (`preview`) and written into the run sheets that use a made-up switch. | `storeBuild.test.ts`, `made-up-gate.test.tsx`, `plansy-build.test.tsx` |
| 2 major: web night page | The card carries the event's status. A warning shows. For cancelled or postponed there is no clock line, no "Leave now" and no trip-time picker. | `night.test.tsx` |
| 3 major: reminders | No plan or party reminder is queued for a cancelled or postponed winning event. One already queued is dropped at delivery. The phone's reminder list no longer shows them. | `services/notify/test/db/producers.test.ts` |
| 4 major: "It's on" | Guest link, web decided page and its header tag, guest plan page and phone result say "This event was cancelled" or "postponed". No tick on the web pages. The guest link also shows the warning box; the guest card now has `winner.eventStatus`. | guest and plan `screen-claims` tests, phone plan `screens.test.tsx` |
| 5 major: table size | The plan always carries `going` (members and guests who are in, a count only). Table size and "coming / going" use it on web and phone, the night pages included. The web "Who" line names members and adds "and N more". | API `screen-claims.test.ts`, web and phone tests |
| 8 minor: reply to "suggest this" | Both replies now go through `withFactsNow`. | API `screen-claims.test.ts` |
| 11 minor: cost-map time limit | The cost-map cases get 60 seconds. | the check itself |
| 6: migration numbers | Renumbered to `20261222200000` and `20261222200100`. It was needed: `main` now holds `20261222160000`. | database built from zero |

## Open

- Finding 7 (price and date checks on a read page are loose).
- Finding 9 (visit checks can live almost 8 days; the nightly job also deletes other old rows; a visit check counts as "in use").
- Finding 10 (`/plans/[id]/booking` is at 299.3 KB of 300; unchanged by this work).

## Known limits

- The "It's on" push sent at lock time does not look at the event's status. The plan lists and status chips on the home screens can still say "It's on".
- A reminder already handed to the WhatsApp worker before the event is called off still goes.
- Sold out and moved events keep "It's on" and their reminders; the warning says what changed.
- `preview-aab` takes the preview marker from `preview`. A `preview-aab` file must never go to a store track.
- A local APK or AAB build now shows nothing made up unless `EXPO_PUBLIC_PREVIEW_BUILD=1` is set for the command.
- A night card saved on a device before this change has no event status or guest count until it is read again.
- `services/whatsapp` `build` fails on `main` too (`src/people/cli.ts` imports from `evals/`).
- Not run: a real phone, a real WhatsApp number, browser end-to-end tests, GitHub Actions. The monorepo build runner does not start in the cloud container, so packages were tested one by one.

## Founder said

Nothing.
