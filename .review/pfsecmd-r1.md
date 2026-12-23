Round: 1
Findings: 6
Blockers: 0
Majors: 0
1. [minor] apps/mobile/src/features/settings/Data.tsx:88 Asking for deletion does not put the date on the account saved on the phone. Input: delete the account on the phone, close the app, open it again within 30 minutes. My probe: `deleteAt` is missing in memory and on the phone, and the start decision is `/tonight`, where every call is refused; the case finding 7 is about, by another door. After 30 minutes the session ends and the phone signs out by itself. Fix: in `remove()`, after the answer, `setUser({ ...state.user, deleteAt: r.deleteAt })`, as `keep()` already does with null.
2. [minor] apps/api/src/lib/link-misses.ts:17 with docs/ops/STAGING.md:360: on staging 60 wrong or expired party or plan links in an hour, from anyone, now also shut every party page and link preview for all visitors, for up to an hour (before: only guest actions). The hand-over says setting `GUEST_GATEWAY_SECRET` cures it. STAGING.md says it does not: the front door shows every visitor as one address, secret or not. Production refuses to start without the secret. Fix: pass the real address through the front door before testers use links, and correct the advice in the hand-over.
3. [low] apps/api/src/lib/limits.ts:169 A real link takes a place while it is looked up. Input: an address at 59 of 60 misses, ten opens of one real link at once: one 200, nine 429, though nothing was wrong. Only near the limit; with no misses, 55 real opens at once all answered 200 and counted 0. Fix: accept it and say so in the comment.
4. [low] apps/mobile/src/features/onboarding/screens/Code.tsx:60 Saves kept on the phone stay there after "Keep my account" until the next sign-in, and nothing says so (by reading: only the code screen, and on main the name screen, move them). Nothing is lost. On main the kept plans have their own button in Plans. Fix: run main's `moveIn` after a successful Keep.
5. [low] apps/mobile/src/features/settings/Data.tsx:142 A person sent here to keep the account sees the "Delete my account" form until the status call answers. Deleting still needs the typed word. Fix: when the saved account has `deleteAt`, show the waiting screen from the start.
6. [low] apps/web/app/(guest)/_lib/server.ts:34 and party/_lib/server.ts:22: the comments still say all previews are counted against one address. With the secret that is no longer true. Fix: one line each.

## The brief, point by point (own input in brackets)
- **3 staff routes: done.** API part was on main already. [Founder role on two accounts, one pending, one suspended: all 9 staff routes of the contract and the link-out numbers answered 401 or 403; a live one got 200 on the numbers.] Takes, self-booking, WhatsApp and admin actions check both (read, not run). The console now refuses pending staff. Its test fakes the database, so I ran its select as the signed-in role on the real schema: `deleted_at` is readable, so live staff are not locked out.
- **5 link previews: done.** [Miss counts 1, hit 0; 150 wrong codes at once on both previews: 60 answers, 90 refused, count 60 (the 60-a-minute limit also caps this one; the job's own test, 5 left and 30 sent, proves the new limit); signed-in guesser counted by address; IPv6 by /64; an error inside gives the place back; the place goes back to its own hour; a wrong secret does not choose the address.] A mis-shaped code answers 400 and is not counted, which gives nothing away.
- **7 phone sign-in: done**, apart from finding 1 above. [Real API: signing in while pending gives `deleteAt`; a refused call then a refresh keeps the session; Keep answers 200, the profile opens, and the next refresh has no `deleteAt`.]
- **8 README: already fixed on main**, true: both named tests exist.
- **9: change given, `modules/guests/` untouched**, true. Read, not run.
- **4: written up, not built**, and true. [Own SQL as the signed-in role: a pending account renamed itself and saved allergies with no consent; it could not read or change another person or undo its deletion; pending staff still read another person's row.] The consent gap is open to every signed-in person for their own data. It is older than this work and deserves its own task soon.
- **A test that failed first: true.** New tests on the old code: API 4 failed of 28, web 2 of 3, console 1 of 3, phone 3 of 100, each for the right reason.
- One commit per item, nothing outside the named files, STATUS.md not touched: true.
- Known and declared by the job: `joinPlan` and the party routes for signed-in people take a link code and do not count misses.

## Merge with origin/main (f4032ee60): three conflicts, all in apps/mobile/src
Main's pf27 changed the same lines. Keep both sides:
1. `features/onboarding/screens/Code.tsx`: imports: keep main's, add only `import { nav } from "@/src/features/me/nav";` (drop `saveStore`). Body: right after `recordTerms`, put the whole `if (s.user.deleteAt) { ... return; }` block, then main's `held` / `moveIn` / `setMovedPlans` lines; drop the branch's `movePhoneSaves` line. The order matters: main's move-in must not run for a pending account.
2. `features/onboarding/__tests__/harness.tsx`: options and the `fakeApi` call take both `firstName` and `deleteAt`.
3. `shell/__tests__/fakeApi.ts`: options take both; the user keeps main's `firstName` and gets `...(opts.deleteAt ? { deleteAt: opts.deleteAt } : {})` at the end.
Resolved this way in a throwaway copy: API 50 passed, web 307, console 106, phone 169; typecheck of the four apps green (10 of 10 tasks).

## Test counts on the branch
API 74 passed (5 files, 12 of them my probes), web 307, console 3, phone 146 (7 files, 2 of them my probes). Changed files and those beside them only. Nothing was tried on a real phone or in a browser.
Tests: pass
Verdict: minors only
