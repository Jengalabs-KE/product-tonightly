# pt5-fix2

Status: finished

Ran as: opus, effort medium, as the brief asked. No helpers or sub-sessions.

Branch: `claude/pt5-fix2-privacy-73ze4t` = `claude/pt5-fix1-privacy-zy7ksm` at `ee31c10b6` + `origin/main` at `1a34c5bd4` + this fix. The merge had no conflict.

## What changed

**The major: a picture could still be added from the event page.** On the phone, that page's Takes tab shows people's first names, their words and that they visited.

- A picture can no longer be added on an event's page, on web or phone. The app hides the button and the API refuses it (400). A tester can still send words from there.
- Pictures stay on three screens: Trending, the events list, and a thing to do.
- The rule is one line in `packages/contracts/src/feedback.ts`. The web, phone and API tests that named the event page now expect no picture there. The phone test also opens the form on both event routes.
- Row 44 of `docs/legal/19-tester-privacy-check.md` says the same.

The check's three lows were left alone, as the brief asked.

## Tests run

Only the changed files' tests and those beside them, as the rules ask. No full web, phone, API or database suite. Contracts ran whole because it is small.

| What | Result |
|---|---|
| Contracts, all | `Test Files 26 passed (26)`, `Tests 357 passed (357)` |
| Web, `src/consumer/feedback` | `Test Files 1 passed (1)`, `Tests 7 passed (7)` |
| Phone, `src/features/feedback` | `Test Files 1 passed (1)`, `Tests 8 passed (8)` |
| API, `test/contract/feedback.test.ts`, on a database built from all 144 migrations | `Test Files 1 passed (1)`, `Tests 19 passed (19)` |
| Type check: contracts, API, admin, web, phone | no errors |
| Lint: the changed code and test files, and the web and phone feedback folders | no errors |

With the event page put back on the list for a moment, 2 web tests and 2 phone tests failed. So the tests do catch it.

## Done when

The brief has no "Done when" list. These are its asks:

1. Merge current `origin/main` into the fix branch: **yes**, at `1a34c5bd4`.
2. Fix only the one major: **yes**.
3. Tests of each changed package, and type checks: **type checks yes; tests narrowed** to the changed files, because the rules say that wins.
4. Hand-over: **this file**.

## Known limits

- The picture comes from the tester's own photos. Someone can still save a picture of an event page and add it from Trending. The form asks them not to.
- Not checked: a real phone, a signed-in visit in a browser, or the web first-screen size. The check found `/me` right at its 300 KB limit.
- Two local set-up faults, not from pt5 and not touched: `scripts/db-start.sh` stopped when its Docker network did not exist yet, so I made the network by hand; and `turbo` could not start builds on this machine, so I ran them with `pnpm -r`.

## What is left

- The merge session tests the merged result.
- Nilay and the advocate: approve the notice words and the 3-year time. The Kiswahili needs a fluent reader.
- The check's three lows, and the plan-delete fault it found on `main`, are still open.
- Landing order, as before: database step, API, web and console, then a new phone build.
