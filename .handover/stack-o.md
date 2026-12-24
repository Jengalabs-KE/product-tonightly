# stack-o: the phone app makes room for Android's keyboard

Verdict: ready. Base: `origin/main` at `d2153b12a`. One squashed commit for the piece, one for these notes.

## What is in
Pages: the root layout leaves the room the keyboard takes. Sheets: each sheet's own window does the same, and a sheet pulled up keeps the right half-height stop. iOS and web are unchanged.
The code was read in three rounds by a second reader: no blocker, no major.

## Counts
Run on the piece's last code commit `5edf12e97`. The code here (`apps`, `packages`) is the same, compared file by file; only notes were added after it.

| Check | Result |
| --- | --- |
| types and lint, ui-native and phone | no error |
| ui-native tests | 1373 passed, 0 failed |
| phone tests | 2623 passed, 2 skipped, 0 failed |

An earlier run had two red tests: four stored pictures (`plus.test.tsx`, two sheets, light and dark) did not know the two test names this change gives to views of a sheet. They were renewed. Compared line by line twice, the second time by someone else: the two names are the only difference.
Web, API and database tests did not run: nothing of theirs changed.

## Not proven
Most sheets with the keyboard open have not been seen on a phone. Rows in `docs/OPEN-ITEMS.md`.

## Release
A new phone build. No database step, no web or API release, no switch.
