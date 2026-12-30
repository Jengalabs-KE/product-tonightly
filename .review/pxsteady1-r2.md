# pxsteady1, short check, round 2 of 2

Reviewed commit: `e56f8afda4a68ec5f5b123e3519cdca7fc858e09`, against `f21574e90` and `origin/main` at `73f414ba8` (which is in the branch already); also joined on trial with the newer `origin/main` `c4c1100f9`
Blockers: 0
Majors: 2 (small, one kind, one repair, tried)
Minors: 1

Both majors of round 1 are closed. The list of what each wait covers is true. Nothing of main's is lost. Two tests still hold less than main's, by the rule of this check: each may now wait up to 5 seconds where one turn is enough. No page has a fault from it today. A repair of three places is at the end; it was tried and needs no further round.

## 1. Findings

| No. | Severity | Where | Trigger and what is wrong | Smallest fix | Tried | Main too |
|---|---|---|---|---|---|---|
| 1 | major | `apps/mobile/src/features/search/__tests__/screen.test.tsx:68` and `:69` | "chips narrow results". Make the page ask 300 ms after the tap on "Right Now", or draw the answer 300 ms late: main's test is red both times, this one is green. | One turn, then ask; one turn, then read. See the repair. | yes: green as it is, green with every turn 100 ms late, red with each of the two delays | no |
| 2 | major | `apps/mobile/src/features/onboarding/__tests__/reskin.test.tsx:64` | "Me without an account". Make the page draw the count of saves 300 ms late: main's test is red, this one is green. | One turn, then read. See the repair. | yes: green, green with every turn 100 ms late, red with the delay | no |
| 3 | minor | `apps/mobile/src/shell/__tests__/listening.ts:9` | `listening` gives an element up to 5 seconds to hear a press. When the press code of the web rendering package starts to listen 300 ms late, main's 6 press tests are red and these are green. Only that package can do this. The two ways tried from our own code (the press off, or a still box, for the first 300 ms) are red in both. | One turn, then look at the element. See the repair. | yes: green, green with every turn 100 ms late, red with the late listening | no |

Why 1 and 2 are majors: the brief calls a test that holds less than main's a major, and that is what the trials show. Both tests are about something else than speed, so the loss is small.

## 2. Round 1's findings by their own triggers

| Finding | Closed? | Seen |
|---|---|---|
| 1, the winner's tap | **yes** | tap 300 ms late: red. 1500 ms late: red. No tap: red. Two taps: red. As it is: green. |
| 2, "Follow back" | **yes, as asked** (told, not mended) | Seen again on the profile and the Followers list: with the list late, "Follow back" until it is in; with the list refused, for good and with no word about it. The row in `docs/OPEN-ITEMS.md`, the sentence in `.handover/pxsteady1.md` and the comment at the wait are there and true. |
| 3, 4, 5, 6 | yes | The comments are true. The wait that never waited is gone. With the press look taken out, all 5 press tests are red. |

## 3. Every wait: one thing taken out or delayed by 300 ms

Each change was made in memory for one run, never in a file.

| Wait | Red in both | Green in both | Main red, branch green |
|---|---|---|---|
| `plan/premiumFeel`, 5 presses | no press look; the press off for 300 ms; a still box for 300 ms (main 4 of 5 red, the branch 5 of 5) | the look 300 ms late | the package listens 300 ms late (number 3) |
| `plan/premiumFeel`, winner | no tap; tap 300 ms late; two taps | | |
| `night/album`, consent | no press look; the press off for 300 ms | the look 300 ms late | the package listens 300 ms late (number 3) |
| `night/album`, Remove | does nothing; stays off 300 ms longer | the photo goes 300 ms late | |
| `explore/screens`, pitch | does nothing; deaf for 300 ms | the sheet opens 300 ms late | |
| `explore/screens`, two reactions | does nothing; deaf for the first 300 ms; deaf for 300 ms after the first tap | the tap acts 300 ms late | |
| `me/tillyLate` | the second question lost; deaf for 300 ms after the first | the second goes 300 ms late | |
| `onboarding/ageDeclared` | the next page never opens; Next deaf for 300 ms | the next page opens 300 ms late | |
| `onboarding/twoPeople` | the tap does nothing; acts 300 ms late; deaf for 300 ms | | |
| `settings/phoneData` | the page still counts as changed, for good or for 300 ms | | |
| `settings/phoneSettings` | the button does nothing; deaf for 300 ms | the words come 300 ms late | |
| `thing/thing`, a thing to do | Next does nothing; deaf for 300 ms; its own time lost or 300 ms late | the plan is sent 300 ms late | |
| `thing/thing`, an event | Next does nothing; deaf for 300 ms; the event's time 300 ms late | the plan is sent 300 ms late | |
| `shell/notTold` | the question never hears it; hears it 300 ms late | it goes 300 ms late | |
| `me/goneFromScreen` | the old copy kept (4 of 5 red, "a Take" green, as the comment says) | the old copy goes 300 ms late | |
| `search/screen` | "open now" not asked; the old rows stay | | asked 300 ms late; answer drawn 300 ms late (number 1) |
| `onboarding/reskin` | never counted | | counted 300 ms late (number 2) |
| `me/reskin`, `plus/plus`, `ui/screens`, `answered` | the page draws every answer 300 ms late, or asks 300 ms late: the same tests by name (3 and 3, 1 and 1, 2 and 3); someone you follow shown as not followed | | |

With every turn 100 ms late, main's versions are red (5 of the 6 tried in `plan/premiumFeel`, the search chips, "Me without an account") and the branch's are green. The work does mend what it was for.

## 4. Is the list of what a wait covers true?

**Yes.** For every saved picture that reads something I held back one read at a time and noted what the page says until it is in: `me/reskin`, `plus/plus`, `ui/screens`, 26 pages.

- One untrue sentence: "Follow back" for somebody you follow. It is told.
- All else is a part not there yet, a loading mark, or true words: "Your Takes" without its count, "How was this place?", "About the venue", "Plan this" until your plans are in.
- The search row and the count of saves: read in the page. "Searching…" and "…" are what stands there.
- The sign-out question: true as told, and it has its row.
- Not named in the list, nothing untrue: "Place Takes" and "Take after a plan" (a loading mark, chips not there yet).

## 5. Main's newer tests

- Main is in the branch in full. The join of the code needed no hand work.
- The 21 test files of the phone app and the packages that main changed from the start of this work to `73f414ba8`: 20 are the same as main's. The other, `me/goneFromScreen`, keeps main's change (the exact address) and has one wait and one comment more.
- 3115 lines that open a test or a group in the phone app, the same on main and on the branch. No saved picture differs.
- **Main moved during the check** (`c4c1100f9`, sign-up on the phone). Joining it gives **one conflict**, in `apps/mobile/src/features/onboarding/__tests__/reskin.test.tsx:59-65`. Keep both: main's new line for "Moved" (it waits for the words "Saves and plans now go with you") and the branch's block for "Me without an account". Taking the branch's side whole would lose main's stricter wait. Joined that way, all is green (below), and against main the tests only gain lines, apart from the ones this work changes.

## 6. No file of the app outside `__tests__` changed

True. Outside `__tests__` the branch adds two hand-overs and the round 1 report, and three rows in `docs/OPEN-ITEMS.md`. No package changed.

## Tests: pass

The whole phone app once, on the reviewed commit (some of the trials above ran beside it):

```
Test Files  204 passed (204)
Tests  3404 passed | 2 skipped (3406)
Duration  529.08s   exit 0
```

The 16 changed test files, ten times, four at a time, beside a busy loop on each of the 4 processors:

```
run 1: Test Files 16 passed (16) Tests 343 passed (343) Duration 124.06s exit 0
run 2: Test Files 16 passed (16) Tests 343 passed (343) Duration 96.67s exit 0
run 3: Test Files 16 passed (16) Tests 343 passed (343) Duration 90.48s exit 0
run 4: Test Files 16 passed (16) Tests 343 passed (343) Duration 83.02s exit 0
run 5: Test Files 16 passed (16) Tests 343 passed (343) Duration 87.36s exit 0
run 6: Test Files 16 passed (16) Tests 343 passed (343) Duration 84.88s exit 0
run 7: Test Files 16 passed (16) Tests 343 passed (343) Duration 99.40s exit 0
run 8: Test Files 16 passed (16) Tests 343 passed (343) Duration 102.40s exit 0
run 9: Test Files 16 passed (16) Tests 343 passed (343) Duration 104.49s exit 0
run 10: Test Files 16 passed (16) Tests 343 passed (343) Duration 99.49s exit 0
```

The branch joined on trial with the newer main (section 5): the 16 files, all of `onboarding`, and the two other test files that main changed:

```
Test Files  33 passed (33)
Tests  591 passed (591)   exit 0
```

The repair, the 4 files it touches (two of them through `listening`), ten times beside the same load, then once on the joined copy:

```
run 1 to run 10, each:   Test Files  4 passed (4)   Tests  81 passed (81)   exit 0
joined copy, once:       Test Files  4 passed (4)   Tests  81 passed (81)
```

Not checked:

- The repair in the whole phone app; only in the files it changes.
- Two reads held back together; reads that are refused, except the one of number 2 of round 1.
- The seven tests that the branch leaves alone. They were green in the whole run.
- The whole phone app on the joined copy; only 33 files of it.
- Types and lint were run with the repair in: all exit 0. Not on the branch without it.
- A phone, a browser, the phone app's database tests, other packages.

## The repair, tried

Three places, tests only. The changes of number 1, 2 and 3 can each be taken alone.

```diff
diff --git a/apps/mobile/src/features/onboarding/__tests__/reskin.test.tsx b/apps/mobile/src/features/onboarding/__tests__/reskin.test.tsx
--- a/apps/mobile/src/features/onboarding/__tests__/reskin.test.tsx
+++ b/apps/mobile/src/features/onboarding/__tests__/reskin.test.tsx
@@ -8,2 +8,3 @@ import type { ReactNode } from "react";
 import { afterEach, describe, expect, it, vi } from "vitest";
+import { hookedUp } from "@/src/shell/__tests__/listening";
 import { describePage, words } from "../../me/__tests__/describePage";
@@ -60,6 +61,7 @@ const SCREENS: Array<{ name: string; signedIn?: boolean; newAccount?: boolean; e
   { name: "Me without an account", signedIn: false, element: () => <NoAccountMe />,
-    // The row is there before the phone has counted its saves.
+    // The row is there one turn before the phone has counted its saves.
     ready: async () => {
       await screen.findByTestId("me-phone-saves");
-      await waitFor(() => expect(screen.getByTestId("me-phone-saves").getAttribute("aria-label")).not.toContain("…"));
+      await hookedUp();
+      expect(screen.getByTestId("me-phone-saves").getAttribute("aria-label")).not.toContain("…");
     } },
diff --git a/apps/mobile/src/features/search/__tests__/screen.test.tsx b/apps/mobile/src/features/search/__tests__/screen.test.tsx
--- a/apps/mobile/src/features/search/__tests__/screen.test.tsx
+++ b/apps/mobile/src/features/search/__tests__/screen.test.tsx
@@ -5,2 +5,3 @@ import { SafeAreaProvider } from "react-native-safe-area-context";
 import { afterEach, describe, expect, it, vi } from "vitest";
+import { hookedUp } from "@/src/shell/__tests__/listening";
 
@@ -66,5 +67,7 @@ describe("Search screen on GET /search", () => {
     fireEvent.click(chip("Right Now"));
-    // One row is on screen already: wait for this search to be asked, then answered.
-    await waitFor(() => expect(load.calls.at(-1)).toMatchObject({ openNow: "true" }));
-    await waitFor(() => expect(screen.getByTestId("search-count").textContent).not.toBe("Searching…"));
+    // One row is on screen already: one turn for this search to be asked, one for its answer to be drawn.
+    await hookedUp();
+    expect(load.calls.at(-1)).toMatchObject({ openNow: "true" });
+    await hookedUp();
+    expect(screen.getByTestId("search-count").textContent).not.toBe("Searching…");
     expect(resultIds()).toHaveLength(1);
diff --git a/apps/mobile/src/shell/__tests__/listening.ts b/apps/mobile/src/shell/__tests__/listening.ts
--- a/apps/mobile/src/shell/__tests__/listening.ts
+++ b/apps/mobile/src/shell/__tests__/listening.ts
@@ -1,2 +1,2 @@
-import { act, waitFor } from "@testing-library/react";
+import { act } from "@testing-library/react";
 import { expect } from "vitest";
@@ -4,7 +4,10 @@ import { expect } from "vitest";
 /**
- * Waits until a row or button hears a press. It is on the page a moment before that: the web build
- * starts listening in an effect, and marks the element with this property when it does. A press
- * sent in between is lost.
+ * Gives a row or button one turn to hear a press, and fails if it does not by then. It is on the page a
+ * moment before that: the web build starts listening in an effect, and marks the element with this
+ * property when it does. A press sent in between is lost.
  */
-export const listening = (el: Element) => waitFor(() => expect(el).toHaveProperty("__reactResponderId"));
+export const listening = async (el: Element) => {
+  await hookedUp();
+  expect(el).toHaveProperty("__reactResponderId");
+};
 
```

Verdict: may it land: **no as it stands, yes with the repair above.** The rule of this check leaves no other answer with two majors, but nothing else is open and no further round is needed. If the owner of the plan takes the small loss instead, the first row below goes in with it.

## Ready rows for docs/OPEN-ITEMS.md

Only for the case that it lands without the repair. The three rows that the branch adds stay as they are.

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxsteady1 round 2, #1 and #2 | `.review/pxsteady1-r2.md`; apps/mobile/src/features: `search/__tests__/screen.test.tsx`:68-69, `onboarding/__tests__/reskin.test.tsx`:64 | Two tests wait up to 5 seconds where one turn is enough, so a page that asks, answers or counts 300 ms late stays green. Before this work they were red then. Fix, tried: the repair in the report. | test repair |
| pxsteady1 round 2, #3 | `.review/pxsteady1-r2.md`; `apps/mobile/src/shell/__tests__/listening.ts`:9 | `listening` gives an element up to 5 seconds to hear a press. Fix, tried: one turn, then look at the element. | low |
