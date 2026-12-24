# pwfix-lastphone

Status: finished
Run as: the model named in the brief (sonnet), effort medium.
Branch: claude/pwfix-lastphone-45t8f3, from origin/oracle/stack-1224h-land.

## What changed (phone)

- pwfix22: moving in says what moved and what did not (saves, plans, a place no longer listed); a code refused five times says to ask for a new one; the food consent Save button weighs the same as Skip; segmented labels wrap.
- pwfix29: the offline words no longer say a vote is saved (BRAND.md updated to match); a bad plan id says not found; a plan loads again when back online; faces show only people coming; organiser can remove a member or say no, with a confirm step.
- pwfix31: "Voting is open again" only when it was reopened; warnings, address, Directions and "See the place" on the result; a closed place cannot be messaged or called, and you can save your own booking.
- pwfix35: asks before dropping unsaved changes; says why a sixth area is refused and when taste picks were not saved; "Selected" is not a button; download limit shown; a kept account says nothing will be deleted.
- pwfix7: not changed here. The web task's commit 023f3eee3 (branch claude/pwfix-lastweb-l7l20e) covers it on the phone and the server. I built a phone-only version, then backed it out (commits 867423839 and d81541545 cancel out).

## Tests run

Full suite not run.

- Each fix had a test that failed first: pwfix22 (9 failed | 51 passed, and the segmented label test), pwfix29 (4 failed), pwfix31 (5 failed), pwfix35 (7 failed).
- apps/mobile, me + shell + onboarding + plan + settings, one run: `Test Files 1 failed | 65 passed (66)`, `Tests 1 failed | 1051 passed | 2 skipped (1054)`. The failure was the download page snapshot (the new limit line). Snapshot updated.
- After that update, me/reskin + night + shell/phoneKeys, final three runs: `Test Files 11 passed (11)`, `Tests 277 passed (277)`. The run straight after the update showed `1 failed | 276 passed (277)`; the name was not captured and it did not come back.
- packages/ui-native, whole package: `Test Files 27 passed (27)`, `Tests 1367 passed (1367)`.
- Type checks: apps/mobile and packages/ui-native pass.
- Lint on the changed mobile files: clean.

## Done when

- pwfix7: not mine (web task owns it). See above.
- pwfix22: done, tested.
- pwfix29: done, tested. The bad plan id check ("API not asked") was added after the first failing run and was not seen to fail on its own.
- pwfix31: done, tested.
- pwfix35: done, tested.
- A failing test first for each: yes, with the one exception above.
- No new consent or legal wording: none written.

## Known limits

- Nothing was walked on a real phone or in the running app.
- Android back and the iOS swipe guard on unsaved changes are untested on a device.
- The five-refusal count resets if the code screen is left.
- The offline wording is in the shared kit, so other phone screens that use it change too.
- A closed place reached from its own place page still opens the booking sheet as before.
- "Still voting" can show if the reopen message is older than the first page of chat.

## Left, for the merge

- pwfix7 from the web task: a split kept only on the phone has no `settled` flag, so its "this phone" line would still show when everyone has paid. The live app uses the server routes, so people should not see it.
- The web task's branch also changes apps/mobile/src/features/night. This branch no longer does, so no clash there.
