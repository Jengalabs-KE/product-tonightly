# The whole journey, end to end

Made-up groups of 1, 3 and 12 people go from opening the app to splitting the bill, in real browsers against the real API, job worker and web app. Rows PF35 and PF36 of the finish plan.

## Run it

```
pnpm db:start                             # once: the local database
pnpm --filter @tonightly/tests journey    # about 2 minutes, build included
```

It makes its own empty database (`tonightly_journey_test`), builds the web app, starts the API on port 5186 and the web on 5188, and stops both at the end. `JOURNEY_SKIP_BUILD=1` reuses the last build. It is not part of `pnpm test` and no CI job runs it.

The build goes into `apps/web/.next` and points at the journey's ports, so it overwrites any web build you had there: build again before serving the web app yourself, and do not run the journey while something is serving from that folder. If the Playwright browser for this version is not installed, set `PW_CHROMIUM` to a Chromium.

It sends nothing. Sign-in codes go to a file, pushes go to a mock, and any browser request that would leave the machine is answered with a blank page.

## What runs (at the same time, 4 at once)

| Group | Decided by | How the organiser starts | Who is in it |
| --- | --- | --- | --- |
| 1 | full vote | asks Tilly | the organiser |
| 1 | Simply decide | searches | the organiser |
| 3 | full vote | searches | a friend with an account, a browser guest; a full tie |
| 3 | Simply decide | asks Tilly | the same; a 1-1-1 tie |
| 12 | full vote | asks Tilly | 2 friends with accounts, 8 guests, 1 late joiner; 2 drop out |
| 12 | Simply decide | searches | the same |

Each one: pick a place, make the plan, share the link, join, vote, lock, "It's on" for everyone, message the venue and record the yes, "We're here", split the bill and confirm a payment.

## Known faults

`faults.journey.ts` has one case per fault, with its file and line in the name. A case is expected to fail while the fault stands, so the run is still green. When someone fixes a fault the run says "Expected to fail, but passed": delete that case's `test.fail` line and the workaround marked with the same number.

## Where a step is not what a person would do

- "Simply decide" plans are made with the API call the phone uses, because the web cannot choose it (F8).
- The table size is typed, after checking that the form and the WhatsApp message offer everyone who is coming, browser guests included.
- To try "We're here", the night is moved to "now" in the test database (`makeItTonight`).
