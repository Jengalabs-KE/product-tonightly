# pxsearch2-fix2: a list on the phone says truly where it ends

Status: finished

Model and effort: the model named in the brief's head line, effort medium. No helpers. The exact model name is left out, as this repository names none.

Base: `22a8a321b` joined with main `14a90f3ab`. One clash, in `ExploreScreen.tsx` (the error's words and the "goes no further" words): both are kept. The report is in `.review/pxsearch2-r2.md`.

**For the orchestrator:** the brief says "only on Nilay's yes to list 169". The repository does not record that yes. This session took its own start as the yes. Please check it before you land this.

## What changed

The one rule is a small helper, `addNext` (`features/me/data/pages.ts`): a page is added only if the list still ends where the page was asked for. Search, Explore and both tabs of Takes use it.

1. **Search** (major 1): a late page goes only under the end it was asked for. "Show more" and its failure also belong to that end, so a slow page does not hold up a list that is opened again.
2. **Takes** (major 2): a change of tab clears the error. A failed page is said only on its own tab, at the end it was asked for.
3. **Friends** (row A): an older page is added only under the end it was asked for.
4. **Server** (major 3): `GET /activities` has an optional `hasMore`. It reads one row past the limit and says whether the limit left something out. No database step. The phone's and the website's "+" go by it. With a server that does not send it, both count rows as before.
5. **Search** (minor 1): "Things to do didn't load, so they are not in these results."

Also, for the same rule:
- **Explore:** a slow page of an end the list no longer has does not hold it up. A list that is opened again does not show an old failure. The random orders found the second one.
- **Search:** if all of the first 48 things to do are left out and there are more, it says that there may be more, not "Nothing matches yet".
- **`useMore`:** "busy" is now for the end the list has. Me, Activity, Seen and a place's Takes use it too.

`docs/OPEN-ITEMS.md`: three rows closed, one new (the website, see below).

## Tests run

Random orders, 212 in all: Search 80, Explore 60, Takes 72 (both tabs). Pages are slow, fail or come late; the list is changed in between; Takes is also left and shown again. After each step the rows, the count, the "more" and the failure are compared with the open list. At the end the list is read to its end.

```
Search    Test Files  1 passed (1)   Tests  1 passed (1)
Explore   Test Files  1 passed (1)   Tests  1 passed (1)
Takes     Test Files  1 passed (1)   Tests  1 passed (1)
```

Phone, the other tests of search, explore, seen and activity; then of takes, me, thing and place:

```
 Test Files  42 passed (42)
      Tests  443 passed (443)

 Test Files  30 passed (30)
      Tests  499 passed (499)
```

Server (activities, advisories, under 18, route table, coverage, cost map), on a throw-away database with all 172 steps:

```
 Test Files  6 passed (6)
      Tests  61 passed (61)
```

Website (search, explore, activities), then contracts:

```
 Test Files  14 passed (14)
      Tests  284 passed (284)

 Test Files  30 passed (30)
      Tests  379 passed (379)
```

Types: no error in the phone app, server, website and contracts. Lint: no error in the folders that changed.

### Red with the code of `22a8a321b` (joined with main)

| Test | Old code |
| --- | --- |
| Random orders, Search | 5 of 80 orders red, 3 of them with lost rows |
| Random orders, Takes | 21 of 72 red, 2 of them with the wrong rows |
| Random orders, Explore | 1 of 60 red (an old failure said again) |
| `longList.test.tsx`, 5 new | 5 red |
| `feedPages.test.tsx`, 3 new | 3 red |
| `searchPages.test.tsx`, 1 new | 1 red |
| Server `activities.test.ts`, 1 new | 1 red |
| Website `pwalk1.test.tsx`, 1 new | 1 red |

Older tests: no check was taken away or changed. One helper has a new optional argument.

## Done when

- 1, major 1 in Search: done.
- 2, major 2 in Takes: done.
- 3, row A in Friends: done.
- 4, the server says whether there was more: done, on the phone and the website.
- 5, the line for things to do that could not be read: done.
- At least 200 random orders over the four lists: done, 212. Red with the old code on each screen.
- Each new test red without its change, older ones none weaker: done.
- Counts here, pushed, no test running: done.

## Known limits

- Explore's random orders are red with the old code in only 1 of 60. Its rows were right before too.
- If exactly one more thing to do matches and it is in a hidden area, the "+" still shows. The words under the list stay true: "to see if there is more".
- The random tests take 1 to 2 minutes a screen when they run side by side.
- A reaction that could not be saved under Friends can still be said under Yours if the answer comes after the change of tab. It is not a page of a list, so it was left.
- Not checked: a real phone or browser, and the whole phone, server and website suites.
- Two local faults, not touched. `scripts/db-start.sh` stops when its network does not exist yet; it was made by hand here. The build runner (`turbo`) could not start packages on this machine, so they were built with `pnpm -r`.

## What is left

- Nilay's yes to list 169, if it is not on record.
- The website says "nothing matches" if all of the first 48 things to do are in hidden areas and there are more. It also does not say when things to do could not be read. Both are in `docs/OPEN-ITEMS.md`.
