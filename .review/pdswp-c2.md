Check: 2
Fixed: 1
Still open: 0
Tests: pass
1. [fixed] knowledge/research/2026-12-08-source-sweep.md:45 (also :11 and .handover/pdswp-build.md:21, row pdatp) `dominos_pizza_ke` is no longer usable anywhere. `grep -n -i -E "domino|class chain"` over both files gives three lines (note :11, :45; build :21), and every Domino's mention there says "dropped" with a reason. The Kenya spider list in :11 and :45 no longer names Domino's. I re-read the reason logged out on 8 Dec 2026, and it is true. locations/spiders/dominos_pizza_ke.py is 7 lines: it subclasses DominosPizzaInternationalSpider and sets only name, region_code and dpz_market. locations/storefinders/dominos_pizza_international.py sets `custom_settings = {"ROBOTSTXT_OBEY": False}` and requests `https://order.golo03.dominos.com/store-locator-international/...`. That host's robots.txt is `User-agent: *` / `Disallow: /`, with Allow only for /power/ and two /assets/build/xdomain/ files. A1 and pdatp both say the check covers the spider's whole class chain (parent classes and storefinder). Both name the five items: `custom_settings`, `ROBOTSTXT_OBEY`, `requires_proxy`, `user_agent` and download handlers. Both require reading the robots.txt and terms of every host the spider actually requests, not only the brand's home site. A build job that follows pdatp alone now has to open the storefinder and the host it calls, so it would not pass dominos_pizza_ke or another spider that switches robots.txt off through a parent. The tables still parse: all five Brief-gen rows are one line each with 7 pipe-separated fields, and all 19 Table A rows have 13, so A1 holds no stray pipe. `git diff --check a1775495 6cdf4819` is clean. No new blocker or major is in the fix diff, and minors 2 and 3 are no worse. Minor 2 is helped a little, because `user_agent` is now among the items checked across the class chain.

## Notes (not counted)

- [low] .handover/pdswp-build.md:21 and note :11 say the Domino's host's robots.txt "disallows everything". It allows /power/ and two asset files. The path the spider requests is barred, so the reason holds. A1 (:45) quotes the lines exactly.
- [minor, not verified] Scrapy also lets a single request skip robots.txt (`meta={"dont_obey_robotstxt": True}`), and that is not a setting. The five named items do not list it. "robots.txt obeyed", read across the whole class chain, covers it in substance. I did not check whether any All the Places spider uses it, because searching code outside this repository is out of scope here. If a later build job writes the check list as code, it should also search for that meta key.

## How this was checked

- Read only the fix2 diff (`git diff a1775495 6cdf4819`: 3 files, +21 / -3), the round 2 major in .review/pdswp-r2.md and .handover/pdswp-fix2.md. I verified the fix hand-over's self-check myself; I did not take it on trust.
- `git diff --check a1775495 6cdf4819`: no output (clean).
- `grep -n -i -E "domino|class chain"` over the note and the build hand-over: 3 lines, quoted above in substance. Outside .review/ and .handover/, no other file in the repo names Domino's.
- awk field counts: Brief-gen rows 21 to 25 have 7 fields each; Table A rows 45 to 63 have 13 fields each.
- Read logged out on 8 Dec 2026, one fetch each, nothing installed or run: raw.githubusercontent.com locations/spiders/dominos_pizza_ke.py and locations/storefinders/dominos_pizza_international.py (master); https://order.golo03.dominos.com/robots.txt. No account, key or login was used.
