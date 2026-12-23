# pxforget: nothing of the last person stays on the phone

Status: finished

Effort: medium, as the brief set it. The model is the one the brief named; it is left out here because the repository keeps AI names out.

## Checked on main first (`ce05c6e89`)

- `forgetNightData` and `forgetPlanData` were called by nothing. Still there: trusted contact, night cards, pay-to numbers, Square ups, home-safe checks, waiting votes. Also left, and not in the brief: the accepted terms, picked area, Tilly answers and counts, after-save settings, and the plans whose reminder sheet was shown.
- An empty 401, or another service's JSON 401, ended the session on phone and web. A 403 or 404 already did not (`session.test.ts`, `pf27fix.test.tsx`); an HTML 401 neither. Those cases are now tests on both.

## What changed

1. **One place.** Every end of a session (sign-out, deletion, the API's refusal, someone else signing in over it) goes through `apps/mobile/src/shell/session.ts`. It clears everything in one list, `shell/phoneKeys.ts`, which calls `forgetNightData` and `forgetPlanData`. `shell/Shell.tsx` (`bootShell`, the only place the app builds a session) hands that list over.
2. **Cut short or failing.** `shell/leaving.ts`: who is leaving is written down before anything else, also before the API is told. The next start opens signed out and finishes. Until then the old data is hidden: it reads as empty, and late writes for that account are dropped. What the next person keeps meanwhile is not cleared with it. A phone that does not answer holds this up for 5 seconds at most.
3. **Nothing lost track of.** The keychain cannot list its keys, so night and vote data are found through an index. The index is now written before the data, one change at a time, and stays until the data is gone. Before, two plans saved together, or the app closed between two writes, left data nobody could find.
4. **Alerts.** Home-safe alerts are cancelled one by one, and tried again if the phone refuses. All other alerts set or showing are removed too. The phone also stops taking pushes until someone who allows them registers it again.
5. **Only our API ends a session,** phone and web: 401 `session_ended` or 400 `bad_request`. Anything else keeps it.

## Every key on the phone

Under `apps/mobile/src/`. "Goes" means at every end of a session.

| Key | Where | Goes? |
|---|---|---|
| `tonightly.session` | `shell/session.ts:19` | goes |
| `tonightly.onboarding-pending` | `shell/prefs.ts:4` | goes when it is theirs |
| `tonightly.onboarding.draft.<account>` | `shell/prefs.ts:8` | goes |
| `tonightly.onboarding.local.<account>` | `shell/prefs.ts:9` | goes |
| `tonightly.age-later.<account>` | `shell/prefs.ts:11` | goes |
| `tonightly.terms.accepted.<account>` | `features/onboarding/terms.ts:13` | goes (new) |
| `tonightly.aftersave.settings.<account>` | `features/suggest/afterSave/controller.ts:17` | goes (new) |
| `tonightly.aftersave.last-tray.<account>` | `features/suggest/afterSave/controller.ts:18` | goes (new) |
| `tonightly.ask.caps.<account>` | `features/ask/model/caps.ts:18` | goes (new) |
| `tonightly.ask.mic.<account>` | `features/ask/model/caps.ts:19` | goes (new) |
| `tonightly.ask.ai.<account>` | `features/ask/aiConsent.ts:26` | goes (new) |
| `tonightly.hub.area.<account>` | `features/explore/hub/location.ts:58` | goes (new) |
| `tonightly.plan.remind-sheet.<account>` | `features/plan/data/remindSheet.ts:5` | goes (new; was one key per plan with no account in it) |
| `tonightly.night.index.<account>` | `features/night/data/store.ts:22` | goes (new) |
| `tonightly.night.card.<account>.<plan>` | `features/night/data/store.ts:23` | goes (new) |
| `tonightly.night.homesafe.<account>.<plan>` | `features/night/data/store.ts:24` | goes (new) |
| `tonightly.night.contact.<account>` | `features/night/data/store.ts:25` | goes (new) |
| `tonightly.night.squareup.<account>.<plan>` (pay-to number) | `features/night/data/store.ts:26` | goes (new) |
| `tonightly.night.travel.<account>.<plan>` | `features/night/data/store.ts:28` | goes (new) |
| `tonightly.plan.outbox.<account>.<plan>` | `features/plan/data/outbox.ts:19` | goes (new) |
| `tonightly.plan.outbox.<account>` | `features/plan/data/outbox.ts:20` | goes (new) |
| `tonightly.phone.plan.0` to `.4` | `features/onboarding/phonePlans.ts:9` | goes |
| `tonightly.phone.saves` | `features/onboarding/phoneKept.ts:18` | goes |
| signed out: `aftersave.settings.device`, `aftersave.last-tray.device`, `ask.mic.device`, `ask.ai.device`, `hub.area.out` | as the account ones above | goes (new): the next person is asked themselves |
| signed out: `tonightly.ask.caps.device` | `features/ask/model/caps.ts:18` | stays: a count, so signing out gives no new questions |
| `tonightly.first-open-seen` | `shell/prefs.ts:3` | stays: the phone's |
| `tonightly.device-id` | `shell/device.ts:4` | stays: random, for the API's limits |
| `tonightly.low-data` | `features/settings/lowData.ts:10` | stays: a setting of the phone |
| `tonightly.theme`, `tonightly.reduce-motion` | `features/settings/appearance.ts:13`, `:14` | stay: settings of the phone |
| `tonightly.leaving` | `shell/leaving.ts:13` | new; goes when the clearing is done |

`shell/__tests__/phoneKeys.test.ts` fails when code writes a key that is not listed, writes one from a new place, or goes round the store. Tried with a made-up new key: 2 tests failed, as they should.

## Tests run

    mobile  src/shell                                    Test Files  21 passed (21)   Tests  294 passed (294)
    mobile  src/features/night, plan                     Test Files  21 passed (21)   Tests  363 passed | 2 skipped (365)
    mobile  src/features/onboarding, settings, suggest   Test Files  13 passed (13)   Tests  168 passed (168)
    web     pf27fix, pf27, invite, sign-in               Test Files  4 passed (4)     Tests  102 passed (102)

- The new tests against main's code: phone `sessionEnd.test.ts` 21 failed, 9 passed; web `pf27fix.test.tsx` 2 failed, 51 passed.
- Type check (mobile's two, and web) and lint on the changed files: clean. Not run: the full suite, database and browser tests.
- An early version made two night tests ("flight mode", "no network") fail now and then under load. Fixed: a read waits for a save already asked for. After that, 18 runs of the two under load: all passed.

## Done when

- Each item has a test that failed first and passes now: yes for clearing, cut-short clearing, alerts and proxy 401s. Proxy 403 and 404 were already right on main. The list's own test is new and could not run on main.
- Type check clean: yes.
- What only a real phone can show: below, not claimed.

## Only a real phone can show

- That the iPhone keychain and Android keystore really remove each key, and that a killed app finishes at the next start.
- That a home-safe alert set before sign-out does not ring after it, and that alerts already showing disappear.
- That pushes stop after sign-out, and come back after the next person allows them.

## Known limits

- **Server, worth its own task:** the API keeps the phone's push address under the old account after sign-out (`public.devices`; there is no route to remove it). The phone now stops taking pushes itself, but on Android that may need a connection. Sign-out on the API should drop the row.
- The same person signing in again gets no pushes until they open a plan's people page, where the app registers the phone.
- Data left by sign-outs before this change cannot be found, because the account is no longer known. Testers who share a phone should clear it: on Android, clear the app's data. On iPhone the keychain can outlive a reinstall.
- Old `plansy.plan.remind-sheet.<plan>` keys stay on testers' phones: a plan ID and "1", no person.
- If the phone cannot write the note and is closed in the same moment, the clearing is not finished later.
- If a clearing is finished late and the next person is on the same plan with a home-safe alert set, that alert is cancelled too. Rare: it needs a failed clearing first.
- Files in the app's private cache (a voice note, a calendar file) are not covered. Data exports are, as before.
- The web's page size was not measured. The change adds a few bytes to a file on every page, and `/plans/[id]` was 0.6 KB under its limit: run `node scripts/first-screen-check.mjs` on the merge.

## For the merge

- No line is needed in a shared file. `apps/mobile/README.md` (Session row) and the night README are updated.
- Line for STATUS.md: "23 Dec 2026: nothing of the last person stays on the phone (pxforget), ready for review. Every key goes when a session ends, also after a cut-short sign-out; only our API's refusal ends a session. Open: the API should drop the phone's push address at sign-out."

## What is left

A review, and the push address on the server.
