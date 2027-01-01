# pxU1-fix4: no press on the night page does something else than was seen

Status: finished
Run as: the model the brief names, effort medium.
Branch: `claude/button-press-regression-3pfy76`. It is db346e0a7 joined with `origin/main` (14a90f3ab). The one clash, in `docs/OPEN-ITEMS.md`, keeps both sides. `.review/pxU1-r4.md` is copied in. Nothing on main, no pull request, no workflow started. No server file, no database step, no new package.

**Check before landing:** the brief makes this repair hang on Nilay's yes to list 173 (and the one before it on list 155). Neither yes is in the repository. I took the start of this session as the sign that it was given.

## What a person sees now

- **Every button and link of the night page is steady.** One that comes to stand where another one was in the last second is pale with a border and takes no press until that second is over.
- **What stays where it is is never held.** So "I'm home safe" is held only when it has moved, or has just come.
- **The keyboard and a screen reader are not held.**
- **Also when the page is moved down.** The browser can then move the page by itself right after a change. The guard goes by the place on the screen. The new walk found this; it was not in the brief's list. The links at the foot of the website are covered too.
- **A copy from before the crew chose** is not shown while the night is on. The page says "Still opening your night", with "Try again", the three ride links and "Share my trip". It keeps asking and opens by itself.
- **The message to the venue** has no "Could you confirm?" from the planned end on. It still names the day.

Who is told what, and when, is as it was.

## Points

1. The major: closed. The words of a failed tap do **not** have a room of their own. Kept all the time, it would push the venue's numbers out of the first view at 320 wide. So they still move what is under them, and the guard covers it.
2. Minor 1: closed. Minor 4: closed.
3. Minor 2: new row "pxU1 check 4, minor 2". Minor 3: it has its row already, "pxU1-fix3, #1". Minor 5: the count in `.handover/pxU1-fix3.md` is put right.

The brief names 999 and 112. The night page of the website has no such links, before or after this. They are on the phone app.

## Tests

Only what these points need, as the brief asks. **The whole web app was not run.**

The night page's tests, those of every file that uses the changed files, and the kit check; exit 0:

```
 Test Files  17 passed (17)
      Tests  604 passed (604)
```

`night-steady.spec.ts` and `night-view.spec.ts` in a real browser, on a production build:

```
  195 passed (2.0m)
```

108 of these are the new walk: 9 changes of the page, at 320, 393, 768 and 1440 wide, at the top, moved down and at the end. A real mouse presses every place where a button or link stood, over and over, for the second after the change. 20,354 presses, **0 wrong**.

The same kind of test without a browser is `night-press.test.tsx`: 19 changes, 0 wrong. Its places are made up, so it holds the rule and not the real layout.

Types exit 0. Lint (the night page and the browser tests) exit 0. Size, exit 0:

```
First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 294.4 KB.
```

**Red on db346e0a7**, with the new tests put in. Browser walk (18,417 presses):

```
  59 passed, 49 failed
```

Without a browser, `night-press` and `night-slow`:

```
 Test Files  2 failed (2)
      Tests  27 failed | 31 passed (58)
```

New cases that are green there too: walks where nothing lands on another place, the bare rule, the three cases that say when "still deciding" and a copy stay, and the question before the planned end.

**Older tests that changed:** one, in `night-slow.test.tsx`. "1am: names the day" asked for "Could you confirm?". Point 3 takes that away, so it now asks for the message without it, at three moments. None is weaker.

## Done when

- 1 to 3 done: yes.
- Counts here: yes.
- Pushed, and no test or server runs any more: yes.

## What the phone app (pxU2) would have to copy

1. The rule of the second for every button and link, by the place on the screen, not for a screen reader.
2. No copy from before the crew chose while the night is on; the ways home stay.
3. No "Could you confirm?" from the planned end on.

## Known limits

- A copy of a plan with no time yet is shown as before: row "pxU1-fix4, #2".
- If somebody moves the page with a finger within 0.2 seconds of a change, a button can be held for that second without need.
- No real phone, no real screen reader, no real server. That a screen reader's press has no size was tried with a made-up press only.

## What is left

Three rows in `docs/OPEN-ITEMS.md`: "pxU1 check 4, minor 2" and "pxU1-fix4, 1 Jan 2027", #1 and #2.

## Founder said

Nothing typed in this session beyond the brief.
