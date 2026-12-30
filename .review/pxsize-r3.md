# pxsize: room on the plan page of the website, check round 3 (the one extra repair)

Reviewed commit: `3c16b197a`, only what the repair changed after `352c11bdd`. Compared with `352c11bdd` and with `main` (`d9959bbac`).
Blockers: 0
Majors: 0
Minors: 3 (2 new with this repair, 1 in an older test)
Tests: pass
Verdict: may it land: **yes**. Findings 1 and 2 below are one short line each. Best mended before landing, or straight after.

The checker did not write the code. Made-up data only, on this machine only. Nothing in the code was changed by this check.

## 1. Is each finding of round 2 closed?

| Round 2 | Closed? | How it was seen |
|---|---|---|
| 1, major: the terms question comes too late on lines of about 48 to 52 KB a second | **Yes**, see the note | The wait is 4.5 seconds, the number that round 2 tried on those lines (15 of 15 in time at 48, 50 and 52). An answer after 4.3 seconds is in time in the test; round 2 saw it come after about 4.2. Back at 4 seconds: 2 red. |
| 2, minor: a party opened from an ended link waits again, or asks | **Yes** | Both answers of the trigger (never, and after 3.5 seconds): the party opens at once and nobody is asked. Without the link's own limit: 2 red. |
| 3, minor: no test holds a link to 3 seconds | **Yes** | With a wait of 3,001 ms each of the five links turns its own test red, each run alone. |
| 4, minor, `main` too: the keyboard falls back to the page after a vote by key | **Yes** | The next key votes on the next card. Without the change: 2 red. It opened findings 1 and 2 below. |

Note on 1: the slow line itself was not made again here, because this part runs without a browser. The pages take the
same path with the same number that round 2 measured. Only links go another way now.

## 2. Did the repair break or open anything?

**1. Minor, new. One long press of an arrow key votes on card after card.**
- Where: `apps/web/src/consumer/plan/SwipeView.tsx:24` (the keyboard goes on to the next card) with `packages/ui-web/src/components/Huddle.tsx:208` (the card takes a repeated key as a new vote).
- Trigger: the keyboard on the swipe card, the right arrow held down. A held key repeats, and each repeat now lands on the next card. One press and three repeats:

| Code | Votes sent |
|---|---|
| `main` | 1 |
| `352c11bdd` | 1 |
| `3c16b197a` | 4: "In" on four places |

- What it means: votes for places that the person has not looked at. The others in the plan can see them count. They can be changed in the list. It touches people who press keys slowly most.
- Smallest fix: in `Huddle.tsx:208`, `if (!e.repeat && !pending.current) onVote?.(v);`. **Tried**: one vote.
- `main` too: no.

**2. Minor, new. After the last card, a pitch that comes later takes the keyboard.**
- Where: `apps/web/src/consumer/plan/SwipeView.tsx:23-26`. `onCard` stays true when the last card goes away.
- Trigger: vote by key on every card, then go on with the page. The plan loads again every 15 seconds. When a friend has added a pitch, the keyboard jumps to the new card, and the page does not move to show it. The up arrow, meant to scroll, then votes "Maybe" on it.
- On `main` and `352c11bdd` the keyboard stays on the page and nothing is sent.
- Smallest fix: first line in the layout effect, `if (!top) onCard.current = false;`. **Tried**: the keyboard stays, nothing is sent. The cost: when the very last vote does not go through, the keyboard is on the page and not on the card that comes back, as on `main`.
- `main` too: no.

With both fixes in, the three probes of this check and the eight tests of the two swipe files are green (11 of 11).
Neither is a major by the brief's line (page size, text that jumps or can not be read, a font that never comes).

**3. Minor, older test. The first test of `swipeOpens.test.tsx` can go red on a busy machine.**
- Where: `apps/web/src/consumer/plan/swipeOpens.test.tsx`, "says that the cards are loading". Not changed by this repair; it came with this piece, so `main` does not have the file.
- Trigger: seen red once in six runs with the test runner's file cache off and another run beside it. It passed in all other runs. The likely reason: it waits a fixed eight turns for the view's file.
- Smallest fix: wait until the card is there. Not tried.
- `main` too: no.

Looked at and right:
- The joining commit `f7f686c9c` holds nothing of its own. The repair itself is seven files, all in apps/web, three of them tests.
- The pages, the sign-in and the feed keep the longer wait; only the step on a link gives 3 seconds.
- The keyboard is not taken from a text field or from a vote button. With the focus always taken: 4 red.
- No older test is weaker. The two answers beside the limit are nearer to it than before (4.3 and 5 seconds around 4.5; before 3.5 and 4.5 around 4).
- It joins today's `main` without a conflict.

## Page sizes, joined with today's `main`

Limit 300 KB, all pages, `Budget kept.`

| Page | Joined | Round 2 |
|---|---|---|
| /activity | 297.6 | 297.6 |
| /plans | 297.6 | 297.6 |
| /me/privacy | 294.9 | 294.9 |
| /takes | 294.5 | 294.5 |
| /me | 294.0 | 294.0 |
| the plan page | 258.4 | 258.4 |

## Tests: pass

The whole web app once, on `3c16b197a`, in two halves:

```
 Test Files  2 failed | 116 passed (118)
      Tests  18 failed | 1721 passed (1739)
 Test Files  3 failed | 115 passed (118)
      Tests  10 failed | 1398 passed (1408)
```

All 28 were the checker's own mistake: the run was started one folder too high, and these five files open files by a
path from `apps/web`. The same five files (and one more that the name matched) from the right folder:

```
 Test Files  3 passed (3)
      Tests  106 passed (106)
 Test Files  3 passed (3)
      Tests  62 passed (62)
```

So all 3,147 tests of the hand-over have been green here.

Each change taken away (four files, 94 tests):

```
page wait back at 4000             Tests  2 failed | 92 passed (94)
the link gives no limit            Tests  2 failed | 92 passed (94)
no focus on the next card          Tests  2 failed | 6 passed (8)      the two swipe files
focus always taken                 Tests  4 failed | 90 passed (94)
link timer at 3001, each link alone, five runs   Tests  1 failed | 48 skipped (49)   each
```

The first run of "no focus" over all four files had 3 red: the third is finding 3. A first round of these runs was
thrown away, because the runs shared a cache and did not each get their own change.

Joined with today's `main`, not committed: the ten files around the two changes `168 passed (168)`, types exit 0, lint
exit 0, page sizes exit 0.

## Not checked

- A real or a made slow line, and any browser. The keys were tried in the test page only: how fast a held key repeats, and how the ring around the card looks after a swipe with a finger or mouse, was not seen.
- Screen readers.
- The rest of the piece: rounds 1 and 2 have it.

## Rows for docs/OPEN-ITEMS.md

Leave out what is mended before landing. The four rows of round 2 are not needed any more.

| Where from | Where | What | Kind |
|---|---|---|---|
| pxsize round 3, #1 | `.review/pxsize-r3.md`; packages/ui-web/src/components/Huddle.tsx (`onKeyDown`) | A held arrow key on the swipe card votes on card after card, since the keyboard goes on to the next card. Take no repeated key as a vote (`e.repeat`; tried). | minor |
| pxsize round 3, #2 | `.review/pxsize-r3.md`; apps/web/src/consumer/plan/SwipeView.tsx (`onCard`) | After the last card, a pitch that a friend adds later takes the keyboard, and the next up arrow votes on it. Forget the card when none is left (tried). | minor |
| pxsize round 3, #3 | `.review/pxsize-r3.md`; apps/web/src/consumer/plan/swipeOpens.test.tsx | "Says that the cards are loading" waits a fixed number of turns and went red once on a busy machine. Wait until the card is there. | test repair |
