# Review: pxread, round 1

Round: 1
Findings: 6
Blockers: 0
Majors: 0
1. [minor] services/agents/src/finder/router.ts:791-810 **A refused site is not linked, and Tilly gives a wrong reason.** The order says "A refused site is still linked, never read". The finder drops a search result whose page was refused, so no link shows. It also sets `slow`, so the person may read "Some sources were slow; showing what we have.", which is untrue. Refused results still use up the 4 page slots (line 791), so an Ask whose top results are ticket sites can come back with nothing from the web. -> Fix in `router.ts`, by the session that has it: when the error code is `not_allowed`, keep the search title and link as an unread result, do not set `slow`, and read the next result in its place. Do this before the live reader is switched on.
2. [minor] services/discovery/src/discovery/reader_list.py:37-46 **Short names of refused social sites are not on the list.** Discovery's seed finder also never asks `fb.watch`, `instagr.am`, `ig.me`, `m.me`, `messenger.com`, `lnkd.in` and `t.co` (`SOCIAL_SHORT_HOSTS`, seedprobe.py), nor YouTube and other Google hosts (`GOOGLE_HOSTS`, same file). The list is made from sites.py, fetch.py and the city config only. With the stand-in fetcher, the reader asked `fb.watch`, `instagr.am`, `ig.me`, `m.me`, `messenger.com` and `youtube.com` for robots.txt and a page. Discovery's main fetcher does not refuse these either, only its seed finder does. A redirect from one of them to a listed site is still stopped. -> Add `SOCIAL_SHORT_HOSTS` to `groups()`, without `t.co` if links through that shortener should still work. YouTube is a separate choice.
3. [minor] services/discovery/src/discovery/sites.py:43 **Quicket's `.co.za` name is not covered.** The entry holds `quicket.co.ke` and `quicket.com`, but its own terms note also speaks of `.co.za`. The reader asked for and read `www.quicket.co.za` (stand-in fetcher). So Quicket is held under two names and open under a third. `tikiti.co.ke`, which the reader itself lists as a ticket site (page-reader.ts:52), is open too. This does not break the order's words, because discovery refuses neither. -> Ask Nilay. My advice: add `quicket.co.za` to the Quicket entry and make the list again.
4. [minor] services/discovery/config/seeds/nairobi-clearance.toml:24 (and each `cleared = "no"` below it) **Venue sites not cleared for discovery's venue pages are open to Tilly.** 25 sites are marked no. Seven are on the reader's list anyway. The other 18, such as KICC, the National Museums, Sarit and The Junction, wait for "ask the founder". Discovery refuses them for its venue-page job only, so they are outside the order's groups, and the builder was right not to add them alone. -> A decision for Nilay: may Tilly read these when a person asks, while the venue-page job may not?
5. [low] services/agents/src/live/page-reader.ts:73-81 **A few forged Google Maps paths pass.** `google.co.ke/maps;x`, `/maps%3Fq=x` and `/a%2F..%2Fmaps/x` are not seen as `/maps`. Search results do not give such links, and all of `google.com` is refused. -> Cut the path at `;` and at a decoded `?`, and resolve `..` after decoding; or refuse all of `google.*`.
6. [low] .handover/pxread-p1.md:25-30 **Test results are given as counts, not pasted output.** One `sed -i` was also used against the brief; the builder says so. My runs gave the same counts. -> Paste the output next time.
Tests: pass
Verdict: minors only

Reviewed: `git diff origin/main...origin/oracle/pxread`, head dc11886a8, 7 files. Reviewer: a fresh session that did not write this code. Model opus, effort high.

## Was round 1 earned?

Yes. The brief has a "Done when" with its cases. The builder ran the tests the change touches, plus typecheck and lint. The self-check and known limits are in the hand-over and are honest. The one gap is finding 6.

## Does it do what the goal says?

Yes. The reader asks nothing of any site on the list: no page, no robots.txt, no name look-up. The check sits before all three and runs again on every redirect.

- **Scope:** nothing extra. No site in `sites.py` changed, and `router.ts`, `extract.ts`, `explore.ts` and the partner drafts were not touched.
- **`main`:** it has moved, but it changed none of the 7 files. The branch merges with it without conflicts.
- **Finding 1 of pex06 check 2** is closed for every site it names.

## Attack on the block (stand-in fetcher, no real site)

8,589 cases, no request to a listed host and no name look-up of one. Every entry was tried by name and sub-domain, over http and https, directly and by redirect, in these forms:

- capitals, one or more closing dots, wide, circled and bold letters, hidden characters, tabs and line breaks;
- percent escapes, other full-stop characters, backslashes, missing or extra slashes;
- `user@host` forms, `@` after `\`, `#` or `?`, ports 443, 0443 and 8443, an empty port, punycode and accented sub-domains;
- `//host` redirects, a chain with a relative step, and a robots.txt that redirects to a listed host.

My first run showed 72 "leaks". They were a fault in my script, which dropped `/maps` from the two path entries and so asked for a Google home page. The corrected run has none.

What the block does not cover, by design:

- A different name in look-alike letters, or a bare IP address, is a different host to any list. Such an address is read as any unknown site is.
- A copy of a held page on a translation or archive site is read. The request goes to that site, not to the held one. The builder names this limit.

Allowed sites are still read: `netflix.com`, `box.com`, `calendar.google.co.ke` and `luma.com.example` were not caught by `x.com`, `google.*/maps` or `luma.com`. One harmless oddity, shared with discovery's own rule: `eventbrite.<name>.com` is refused.

## Is every refused or held host on the list, and does the test fail when they differ?

Yes for `sites.py`, Luma, the fetcher's social and API hosts, and the city config with its venue lines. I made each change below in a throw-away copy and ran the real tests there.

| Change | Result |
| --- | --- |
| none | passes |
| site added to `sites.py`; host added to a site; Luma host; social host; API host | fails each time |
| held ticket source added to the city config; held venue line added | fails each time |
| entry deleted from, or added to, the reader's file | fails each time |
| site added to `sites.py`, then the reader's own test (TypeScript) | fails, 2 tests |

## The points the brief asked me to judge

- **"Still linked" (finding 1): minor.** The order's sentence is not met, and this will happen in ordinary use once live web search is on. I did not make it a major because the result is safe (nothing read, nothing made up), the dropping was there before this change, the live reader is off by default, and the order forbids this part to touch `router.ts`. It needs its own task; it should not be forgotten.
- **The submission form** (`apps/api/src/modules/ask/reader.ts`): behaves. By reading, a refused link throws, is caught, and returns nothing, so the person fills in the form. No API test covers this and I ran none.
- **The two uncovered hosts:** finding 3.
- **`westgate.co.ke` newly refused:** right. Discovery holds it by every path ("ask-founder"), so the order's rule covers it. When Nilay clears it, the discovery test will ask for the list to be made again.

## Tests

```
services/agents: vitest, the 4 named files
  first run, server busy: 254 passed, 1 failed
    cost-map.test.ts "still reads real node:net use as an outbound call": Test timed out in 5000ms
  cost-map.test.ts again, alone: Test Files 1 passed (1), Tests 54 passed (54)
services/agents: tsc --noEmit: exit 0
services/agents: eslint src/live test/page-reader-held-sites.test.ts: exit 0, no messages
services/discovery: pytest, the 3 named files: 164 passed, 4 skipped in 1.80s (the 4 need a database)
```

The one failure was a time limit on a busy server, in a test this branch did not change. It passed when run again with no change. No full suite, no database, no GitHub Actions and no real site.
