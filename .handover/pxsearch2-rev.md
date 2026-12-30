# pxsearch2-rev

Status: finished
Model and effort: opus, high
Report: `.review/pxsearch2-r1.md`

## Founder said

(nothing)

## Result

May it land: **yes**, on top of `f6747b1`, with three majors added to `docs/OPEN-ITEMS.md`. Main has all three; this piece caused none.

- With this piece and today's main, every search list on the phone was read whole, or said that it was cut: 44 lists, no row twice. On main alone, 8 of the 11 filtered lists tried got stuck ("Can book" at 16 of 160).
- Major 1: things to do stop at 48 and say "48 results".
- Major 2: the Takes feed's "Yours" stops at 30 and does not say so.
- Major 3: "That didn't load. Try again" stays on the button of a new list.

`main` moved from `c4c1100f9` to `f6747b1` during the check. The walks were done again on the two joined. The join was local and was not pushed.

## What changed

Only the report and this file. Report only, no code.

## Tests run

The phone app's search, Explore, Takes, Seen and Activity tests.

Joined with `f6747b1`:

```
 Test Files  47 passed (47)
      Tests  506 passed (506)
```

`bba86359d` alone:

```
 Test Files  47 passed (47)
      Tests  505 passed (505)
```

New tests with main's two screens: 6 of 7 fail, as they should. Types of the phone app, on `bba86359d`: no error. The checker's own walks on the joined code: 32 passed (32) and 12 passed (12).

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The local database, the API and Docker were stopped.

## Known limits

- No real phone and no browser; guest only; from the city centre only.
- Majors 1 and 2 were seen with stand-in answers.
- The race cases ran on `bba86359d`, not on the joined code. The phone screens are the same in both.

## Left

- The clash in `docs/OPEN-ITEMS.md` when landing. What to keep is in the report under "For landing".
- The three majors need an owner.
