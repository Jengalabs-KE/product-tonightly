# Hand-over: pktilly-rev1 (review round 1)

Status: finished
Model: Opus 5.6 (claude-opus-5-6), effort high
Branch: oracle/pktilly-rev1-a1 (commit only, no push)

**Fix needed: 1 major, 0 blockers, 4 minor, 3 low.** The report is `.review/pktilly-r1.md`.

## Founder said

(nothing from Nilay)

## The offline question: it is so

Proved with the real app sheet, on this work joined with main. Send a message with the connection off, turn it back on, send again: nothing goes, by button or Enter, until the text is edited. With main's sheet the same steps send it.

## First fix round's job

`apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx` only:

1. Line 214, `onSend`: `if (offlineRef.current) return false;`
2. Line 225, `onPasteLink`: `if (!shared.onPasteLink(url)) return false;`, then `setText((t) => shared.fieldAfterPaste(t, url));`
3. A test in the app that turns the connection off and on again, for words and for a link.

I tried 1 and 2 in a throwaway copy: they cure all the offline cases. Lint was not run on them.

Do not land the kit change without this fix. The rest can follow; `shared/links.ts` (findings 3 and 4) is the next most useful.

## State

- Merges cleanly with main at 40d5c1d1a.
- No code changed on this branch: only this file and the report.
- No database or Docker was used. The throwaway copy in the run folder is removed.
- Not checked on a real phone.
