# pxsize2: room on /activity and /plans of the website, check round 1 of 2

Reviewed commit: `6995ae6b5`, against its starting point `73f414ba8`. `main` was still at that same commit, so "main" and "before" are one here.
Blockers: 0
Majors: 0
Minors: 3 (1 new, 1 half new, 1 on `main` too)
Tests: pass
Verdict: may it land: **yes**. Finding 1 is a small mend and best made before landing, or straight after.

The checker did not write the code. Made-up data only, on this machine only. Report only: nothing in the code was changed.
Both builds (before and after) were made here and looked at side by side in a real browser at phone size.

## Findings

**1. Minor, new. When the file for "Add to my account" fails and the next question gets no answer, the button stays busy.**
- Where: `apps/web/src/consumer/kept/browserPlans.ts:75-83` (`mover`). Only the download has the 20 second limit. After a failed download the page asks its own server if the file is still there, and that question has no limit.
- Trigger: signed in, a plan kept in the browser, the API client's file failed to download. Tap "Add to my account": the file fails again and the question after it hangs.
- Seen in the browser: after 27 seconds still busy, no word, and every other "Add" button is off. Before this change the page spoke after 20 seconds and the button worked again. How long the browser itself waits was not measured.
- Nothing is sent, lost or marked, the rest of the page works, and a reload helps. It takes two failures in a row, so it is not called a page that fails. It is the one place where a broken line got worse, and the hand-over's "if the download fails ... the page says" is not true there.
- Smallest fix: put the question inside the same limit: `return inTime(moverCode().catch(async (e) => { await (await import("../lib/stale-page").catch(() => null))?.downloadFailed(e); throw new ApiCallError(0, "network", ""); }));`. **Tried**: a test of the trigger is red without it and green with it; the three tests of `keptAdd.test.tsx` stay green.
- `main` too: no.

**2. Minor, the words are new, the loss is on `main` too. The server took the plan but its answer has no plan in it: the page says "It's still in this browser", and it is not.**
- Where: `apps/web/src/consumer/plan/KeptPlans.tsx:157-159` (any error is read as "the code did not arrive"), and the cause in `packages/contracts/src/kept-plans.ts`, `moveKeptPlans` (the plan is taken off the list before its new id is read).
- Trigger: "Add to my account" with two kept plans, and the server answers 201 with `{}`, `{"plan":null}` or nothing.
- Seen: the call was sent and the plan is gone from the browser. The page says "That plan couldn't be added. It's still in this browser. Try again in a moment."
- On `main` the plan goes away too, with no word at all, and the other "Add" buttons stay off. So this is not worse than before, but the sentence is wrong.
- Smallest fix, in `moveKeptPlans` after the two `create` calls: `if (!made?.plan?.id) throw new Error("no plan in the answer");`. The plan then stays, marked, and the page says "We couldn't tell if that plan was added. Check your plans first." It also stops an answer with no id from opening a page that does not exist. **Tried**: red without, green with; the 13 older tests of that file stay green. The phone uses the same function; its tests were not run with the fix.
- `main` too: the lost plan yes, the wrong sentence no.

**3. Minor, on `main` too. On the live site an answer of the right kind with the wrong inside is not refused, so a page can wait for ever, look empty, or break.**
- Where: `apps/web/src/consumer/session/SessionProvider.tsx` (`validate` is off in the live build), `PlansList.tsx` (`listPlans`), `Activity.tsx` (`listActivity`, `calls.list`). None of these was touched.
- Seen, the same in both builds: list of plans `{}`, `null` or empty: /plans shows its loading shape and never says that it failed. List of activity `{}`: "Nothing needs you". Notices `{}`: the whole /activity page says "Something went wrong".
- Not a major: it is the same before and after, so no check got weaker and no page fails where it worked.
- Smallest fix: look at the one list each page needs (`Array.isArray`) and use the page's own error state when it is not there; no notices when that list is missing. Not tried.
- `main` too: yes.

## 1. The sizes, built here

KB as sent, by the size check's own count:

| Page | Before | After |
|---|---|---|
| /activity | 297.6 | **255.4** |
| /plans | 297.5 | **255.5** |
| /me | 294.0 | 252.1 |
| /plans/new | 292.5 | 250.7 |
| /me/want-to-go | 292.2 | 250.4 |
| /sign-in | 266.1 | 224.3 |

- Both pages are under 275: yes.
- No other page bigger: 67 measured, 0 over 300. Counted to the byte on 64 of them (the ordinary setting), /takes is 110 bytes bigger (294.6 KB) and one page is 3 bytes bigger in its own text. All others are level or smaller. Not counted as a finding.

## 2. The checks of the server's answers

114 cases in the browser, on both builds: good answers, a field missing (each of 16 on the plan link's card, 9 on a plan, 7 on an activity row), wrong kind, too long, cut off, not JSON, an error, an older server, a broken line, and damaged plans in the browser.

- 110 gave the same words, the same calls and the same kept plans in both builds. Three differ: they are finding 2. The last was a mistake in the checker's script; made again the right way, it is the same in both.
- The plan link's card: 44 broken answers, all refused before and after. The page says "Couldn't check just now", or that the link has stopped, or to open it. A title of 5,000 letters is cut to 80, as before.
- Plans kept in the browser: 150,000 plans damaged by chance went through the schema and the light copy: 66,114 taken and 83,886 refused by both, no difference. The one gap found needs a list with a hole in it, which saved data cannot hold.

## 3. Slow line, broken line, offline

Slowed to 200 KB and to 60 KB a second, ten cases on each build:

- The layout shift is the same to the fourth place in all ten (0.0081 at most), and so are the end words. Never empty without a sign that it is loading.
- With no account the kept rows come sooner: 0.2 seconds at 200 KB a second, 0.7 at 60. Signed in: about the same.

| Case | Before | After |
|---|---|---|
| The client's file breaks, then a tap on "Add" | "We couldn't tell if that plan was added", and marked as sent | "That plan couldn't be added. It's still in this browser", not marked. The next tap adds it once |
| The file is gone (a new version) | One reload, then "couldn't tell" | One reload, then "Plansy has been updated. Reload this page to carry on." |
| The file never ends | Speaks after 20 seconds | Speaks after 20 seconds |
| The file breaks and the next question hangs | Speaks after 20 seconds | Busy, no word: finding 1 |
| Offline after opening, no account | Rows stay, Remove works | The same |
| Offline, signed in, tap on "Add" | "We couldn't tell ..." | The same |

A tap on "Add" on a good line fetched no extra file.

## 4. Who sees what

- A signs out on /me, B signs in on the same browser: nothing of A is left. B never sees a plan, a kept plan or an activity row of A, at no moment while the pages load.
- B takes over in another tab while A's list is still on its way: only B's list is shown.
- A taps "Add" on a slow file and B takes over in another tab: nothing is sent. Before this change the plan was still sent, with nobody's name on it. Better now.
- Signing in by code with two kept plans: both move once, and the page says so.

## 5. The tests

- The six callers put back to the old ones: 5 red, 2 green, as the hand-over says.
- 15 small breaks of the new code, one at a time (10 in the light rules, 2 in the two lines, 3 in the slow and broken line): each turned a test red.
- Older tests: no line changed or taken away, only added (211 lines in four files).

## Tests: pass

The whole web app with the size check, once, on `6995ae6b5`, in two parts:

```
 Test Files  255 passed (255)
      Tests  3349 passed (3349)
67 pages measured, 0 over 300.0 KB. Budget kept.
```

Types: exit 0. Lint: exit 0.

## Not checked:

- A real phone, Safari or Firefox. No real server or database: the answers were made up in the browser.
- How the site behaves on a server in the development setting, where every answer is checked against the schema.
- The phone app's tests with the fix of finding 2.
- /me, /plans/new, /me/want-to-go and /sign-in: sizes, and one sign-in. Not each of their states.
- The hand-over names one line that must follow in `present.ts`. That was not tried.

## Ready rows for docs/OPEN-ITEMS.md

| Source | Where | What | Kind |
| --- | --- | --- | --- |
| pxsize2 round 1, #1 | `.review/pxsize2-r1.md`; apps/web/src/consumer/kept/browserPlans.ts (`mover`) | When the file for "Add to my account" fails and the question after it hangs, the button stays busy with no word. Put that question inside the same 20 second limit (tried). | minor |
| pxsize2 round 1, #2 | `.review/pxsize2-r1.md`; packages/contracts/src/kept-plans.ts (`moveKeptPlans`) | If the server takes a kept plan but answers without it, the plan leaves the browser and the page says that it is still there. Refuse an answer with no plan id before the plan is taken off the list (tried on the web; run the phone's tests too). | minor |
| pxsize2 round 1, #3 | `.review/pxsize2-r1.md`; apps/web/src/consumer/plan/PlansList.tsx; apps/web/src/consumer/activity/Activity.tsx | On the live site an answer without its list is not refused: /plans loads for ever, /activity says "Nothing needs you" or breaks. Look at the list and show the page's own error. Was there before this piece. | minor |
