# Hand-over: plwa-chk3 (targeted check of the fix3 fix)

Status: finished
Model: opus, effort: high
Branch: claude/plwa-chk3-a1-onfzim (base 459a85d on oracle/plwa)

## Result

Report: `.review/plwa-c2.md` (replaced; the earlier text is in git history).

```
Check: 2
Fixed: 0
Still open: 1
Tests: pass
```

- Item 2 (a venue cancel blocked the rebook): fixed. The rebook goes out, repeat taps stay quiet, and the second
  venue's replies go to its own booking. Test: "after a venue cancel (No tap), the plan can book another place at
  once", plus a probe.
- Item 1 (negation read as yes): still open, major. The 10 listed phrases are fixed. But a negation typed without
  an apostrophe still reads `yes` 0.95 and gives `still_on` on a reminder with no desk item. Examples: "we wont be
  still on", "isnt all good", "dont think we are still on". The same happens with a ‘ or ʼ apostrophe, and with
  "unable" or "haitakuwa". The fix is in the report: widen `NEGATION` at reader.ts:133 and the apostrophe
  normaliser at :176.
- New: 1 minor (handler.ts:130: a typed reply can be filed on a stale cancelled booking from the same venue) and
  1 low (some friendly replies with "no stress" or "don't worry" now go to the desk).
- The flows/ limit leaves no wrong result today: nothing in flows/ acts on `confirmed` bookings yet.

Tests (services/whatsapp, at 459a85d): `vitest run test/venue` 5 files / 343 tests passed; `tsc --noEmit` pass;
`eslint .` pass; `pnpm sim` all checks passed. Probes were run as a throwaway test file that was deleted and never
committed. `pnpm install --frozen-lockfile` exits 1 on ignored build scripts (esbuild, sharp), but every package
installs.

Next: a fix part for item 1 (reader.ts only, plus tests). Then another targeted check.

## Founder said

(nothing)
