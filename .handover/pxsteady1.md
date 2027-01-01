# pxsteady1: the phone tests that are red now and then

Status: finished.

- Model: the one set in the task brief (not named in this public file). Effort: medium.
- Start: `origin/main` at `31dbdfcc9`. `main` has moved by one commit since (web app, and a line in `docs/OPEN-ITEMS.md`; nothing under `apps/mobile`). When landing, keep both changes in that file.
- Tests only. No source file and no saved picture changed.

## The two known reds: cause shown, then mended

Each was made to happen on purpose with a temporary delay (two throw-away files, deleted, not committed).

1. **"a person to add is a row that answers and ticks"** (`plan/__tests__/premiumFeel.test.tsx`). Delay: React's next turn made 100 ms late. Red, with three other press tests in the same file (and the winner test, which read the success tap before it was sent): the press was sent before the row listened. Now the test waits until the row listens.
   Not a fault of the page: the gap is between drawing and React's next turn, under one frame with no delay, which a person cannot press inside.
2. **The saved picture of the Event page** (`ui/__tests__/screens.test.tsx`). Delay: one reply 400 ms late, each in turn. Red on the venue's reply, as reported. Now the test waits until every read has been answered.

Neither needed a row for a fault of the page, but the wait for every read does cover one: a person's profile, and the Followers list, offer "Follow back" for somebody you follow already while the list of who you follow loads or after it was refused (a row in `docs/OPEN-ITEMS.md`).

## The search for the same two shapes

- **Late reply, on the files with saved pictures:** red on many more than the Event page (Today, Explore, Explore feed, Place, Me and Plus pages, Takes, Activity, Seen and others). One wait mends them all.
- **Explore's saved picture** is of its rows still loading. It was so only by luck of timing. The test now holds the rows' replies back on purpose and waits for the rest, so the saved picture is unchanged.
- **React made late, whole phone app:** the first pass turned 53 tests red (most of them saved pictures); after the first mends, 19 in 14 files; after the rest, 5 in the held files. The 2 in `search/premium` came on top once its change was taken back. All are mended except those in files left alone (below).

## Left alone (held or running branches change these files or their pages)

Seven tests still go red with React made late. They are in one row in `docs/OPEN-ITEMS.md`.

- `search/__tests__/premium.test.tsx`: 2 tests (changed by `06500406d`).
- `party/__tests__/screens.test.tsx`: 1 test (changed by `2f34a690c`).
- `plan/__tests__/bookingWords.test.tsx`: 4 tests (changed by `a7d190229`).

## Changed tests: what each held before and now

"Same" means every expectation is as before; only a wait was added.

| File | Test | Held before | Holds now |
| --- | --- | --- | --- |
| `plan/premiumFeel` | a plan row shrinks and dims while held | a press dims and shrinks, no buzz | same |
| | Reduce Motion keeps the dim | dim, no shrink | same |
| | an occasion tile and the crew card answer | both answer, one tick | same |
| | who's coming and call off answer | answers, warns | same |
| | a person to add is a row that answers and ticks | press shows, ticks, row checked | same |
| | shows the winner with no forced wait | exactly one success tap after 50 ms | same; the tap is asked for one turn after the winner |
| `ui/screens` | 9 saved pictures (light and dark) | the saved pictures, light and dark differ only in colour | same pictures, taken once reads are in |
| `me/reskin`, `plus/plus` | saved pictures | the same | same |
| `onboarding/reskin` | Me without an account | the saved picture | same, taken once the saves are counted |
| `night/album` | the consent tick answers a touch | dims | same |
| | keeps the links already on screen | links kept after add and remove | same; one turn before Remove is pressed |
| `explore/screens` | keeps the pitch warning private | warning only to the pitcher | same |
| | shows the dishes ... and a tap reacts | dishes, counts, reaction on and off | same |
| `me/goneFromScreen` | the old copy goes, and the error shows (5 cases) | old copy removed, error shown | same; the first visit's reads are all in first |
| `me/tillyLate` | two questions asked while the answer is read | first goes out, second stays, then goes | same |
| `onboarding/ageDeclared` | an account with no age answer goes on | goes to taste, saves the name | same |
| `onboarding/twoPeople` | what a no cleared does not come back | cleared needs stay cleared | same |
| `search/screen` | chips narrow results | one row for Right Now, the right query and rows | same, read after that search is answered (before, the last search's one row passed the wait) |
| `settings/phoneData` | after a save there is nothing to ask about | Back goes back once | same |
| `settings/phoneSettings` | the voice button says opens soon | says so, asks nothing | same |
| `thing/thing` | both "starts a plan" tests | the plan sent | same |
| `shell/notTold` | the sign-out question goes away | it goes, still signed in | same |

Helpers, new or changed:

- `shell/__tests__/listening.ts`: `listening(el)` (this element hears a press) and `hookedUp()` (React has run what follows the last draw).
- `shell/__tests__/reads.ts`: a fetch that knows which reads are still out.
- `me/__tests__/harness.tsx`: uses it and offers `answered()`.

## Tests run

Phone app, web rendering, made-up data.

The 16 mended test files together, 20 times in a row:

```
run 1 to run 20, each:  Test Files 16 passed (16)  Tests 343 passed (343)
```

The same files with the forced delays, on the final code:

```
React 100 ms late:                     Test Files 16 passed (16)  Tests 343 passed (343)
one reply 400 ms late (the 4 picture files; reply 1 to 12, 14, 16, 20), each:
                                       Tests 54 passed | 47 skipped (101)
```

The whole phone app three times, one after the other, nothing beside it:

```
run 1   Test Files  194 passed (194)   Tests  3085 passed | 2 skipped (3087)   387 s
run 2   Test Files  194 passed (194)   Tests  3085 passed | 2 skipped (3087)   388 s
run 3   Test Files  194 passed (194)   Tests  3085 passed | 2 skipped (3087)   397 s
```

Types (`tsc --noEmit`, `tsc -p tsconfig.node.json`): exit 0. Lint (`eslint .`): exit 0.

## Done when

- Three whole green runs pasted with their counts: yes.
- Pushed: yes.
- No test runs any more: yes (checked in the process list).

## Known limits

- The seven tests above can still go red now and then.
- The late-reply delay was tried on saved pictures only. Other tests that read a page after one wait were checked with the late-React delay, not reply by reply.
- `listening` reads a mark that the web rendering's press code puts on an element. A new version of that package could rename it; the tests would then fail at the wait, not pass wrongly.
- Not run: a phone, a browser walk, the phone app's database tests, other packages' tests, GitHub Actions.
- The branch is the one the session was assigned. Its name does not follow the repository's branch naming rule (decision 146), so land the commits under another name.
- `STATUS.md` was not changed: it is outside this task's files.

## What is left

- Land the branch.
- The one row in `docs/OPEN-ITEMS.md`, once the held work is in.
