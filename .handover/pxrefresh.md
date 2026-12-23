# pxrefresh: a lost refresh answer no longer signs the phone out

Status: finished
Ran as: opus, effort medium. Branch from `origin/main` f58ce8595.

## What people get

On a bad network the API can renew a sign-in and the phone never hears the answer. Before, the phone's next try looked like a stolen key and signed the person out. Now the next try works, seconds or weeks later.

## What changed

- **API, `sessions.ts`:** the same device sends the old key again and gets the same new key.
  - Within 10 seconds: always.
  - Later: only while no API call has used the new access token. The session does not get longer by asking again.
  - Every other use of an old key works as before: refused with 409 within 10 seconds, and after that the whole session ends.
- **How the same key comes back without storing it:** the new key is worked out from the old key, a random salt in the row and the API's own secret (`API_HASH_KEY`), all three together. The database still holds no key.
- **How the API knows an answer arrived:** access tokens carry the renewal's number (`rot`). The first call with the latest number marks the row (`markRotationSeen` in `app.ts`, before every route). One small write per renewal.
- **"Same device"** is the `x-device-id` header, kept as a keyed hash and updated at each renewal. The phone and the web apps already send it.
- **Database step:** `20261224020800_pxrefresh_01_lost_answer.sql` adds three columns to `api_sessions` (`rotation`, `rotation_salt`, `rotation_seen_at`). Run it before the new API starts.
- **Phone:** no logic change was needed, it already sends the saved key again. Two comments corrected, and tests added.
- `STATUS.md`, the API README and the route summary say the new rule.

## The trade-off, exactly

- **What gets weaker:** someone who has a copy of the old key AND the phone's device ID can get the new key too, if they ask within 10 seconds, or later but before the phone's first API call after the renewal. Before, that attempt got nothing (409), or ended the session after 10 seconds.
- **How long that lasts:** normally moments, because the phone calls the API right after renewing. If the answer was lost, or the app closed at once, it lasts until the next API call or until the session runs out (60 days for members).
- **What still catches them:** both then hold the same key. When one side renews and uses the result, the other side's key is an old one, and using it after 10 seconds ends the session for both.
- **What does not get weaker:** a copied key without the device ID gets nothing, as before. A signed-out, expired, suspended or cancelled session is not brought back.
- **Not a strong lock:** the device ID is a plain header. It stops a key leaked alone, not someone who copied the phone's whole storage.
- **Direct reads and live updates** (PostgREST, Realtime) do not pass through the API, so they do not count as "the answer arrived".

## Tests run

Local Supabase stack, made-up data only. Each API module suite ran with its own `vitest.config.ts`.

| What | Files | Count line |
|---|---|---|
| API auth, part 1 (new file, sign-in, security-t9) | 3 passed | `Tests  80 passed (80)` |
| API auth, part 2 (tester codes, seed sign-in, store review) and the route table | 4 passed | `Tests  72 passed (72)` |
| ask | 16 passed | `Tests  124 passed (124)` |
| takes | 11 passed | `Tests  143 passed (143)` |
| seen | 2 passed | `Tests  20 passed (20)` |
| whatsapp | 10 passed | `Tests  82 passed (82)` |
| whatsapp offline, with its Postgres tests on | 4 passed | `Tests  29 passed (29)` |
| advisory | 3 passed | `Tests  39 passed (39)` |
| consents | 1 passed | `Tests  31 passed (31)` |
| editorial | 1 passed | `Tests  6 passed (6)` |
| freshness | 2 passed | `Tests  20 passed (20)` |
| contracts | 26 passed | `Tests  357 passed (357)` |
| Phone against the real API | 2 passed | `Tests  7 passed (7)` |
| Phone, all | 3 failed, 132 passed | `Tests  4 failed \| 2109 passed \| 2 skipped (2115)` |
| Phone `src/shell` and the two failing screen files, after the fix below | 2 failed, 25 passed | `Tests  2 failed \| 457 passed (459)` |
| Phone night screens, alone | 1 passed | `Tests  98 passed (98)` |
| Database tests 001 and 015 | 2 | `Files=2, Tests=1944 ... Result: PASS` |

Type checks: API, phone and contracts pass. Lint passes on the changed API and phone folders.

The phone failures, one by one:

- **Two in `sessionEnd.test.ts` came from this change, now pass.** They used a lost answer as their way to make a session end, which is the bug fixed here. They now use a copied key that was swapped and used elsewhere. What they check is unchanged.
- **`src/ui/__tests__/screens.test.tsx`, the "Ask (answer)" snapshot: still fails, and fails the same on plain `origin/main`.** Not touched.
- **`src/features/night/__tests__/screens.test.tsx`: one test fails when the machine is busy, a different one each time, on `origin/main` too.** Run alone it passes. Not touched.

The full phone run was not repeated after the `sessionEnd.test.ts` fix. The web apps' tests did not run: no web file changed.

## Done when (the brief has no list, so its task line by line)

- Same new key within 10 seconds: done, tested in the API and on the phone against the real API.
- Someone who comes back later than 10 seconds: done, tested at 11 seconds, 1 hour, 3 days and 20 days.
- Lost answer; retry inside and after the window; old key replayed by someone else: done, in `apps/api/test/auth/refresh-lost-answer.test.ts`.
- Trade-off said exactly: above.
- Database step numbered 20261224020800: done; it applied cleanly on the local stack.

## Known limits

- If the answer arrives and is used, but the phone cannot save the new key (the keychain refuses, or the app dies at that moment), the next start still signs the person out after 10 seconds. The API cannot tell this from a copy.
- A browser that cannot keep a device ID gets the old rule. So does a web tab that signed out and in again without a reload, after its next reload, if that very answer is lost.
- Sessions last renewed before this goes live have no salt, so the old rule holds until their next renewal.
- An old key from two renewals back is refused but does not end the session, as before.
- If `API_HASH_KEY` is changed, an answer lost just before the change cannot be sent again.

## What is left

- Nothing for this task. The failing "Ask (answer)" snapshot on main needs an owner.
- Not pushed to main, no pull request.
