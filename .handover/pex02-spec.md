Status: finished
Model and effort I ran as: opus, high
What I did: Wrote the Explore spec, docs/product/20-explore-and-things-to-do.md: the seven parts in order, ten worked Asks, a table of where the older docs (09, 17) disagree with the plan, and open points.
Ran on the Mac API lane (branch oracle/pex02-spec-mac, started from main, which already contains oracle/pex02). Document only; no code, no DB tests needed (none could run here anyway: no PostGIS on the Mac).
Files changed: docs/product/20-explore-and-things-to-do.md (new), .handover/pex02-spec.md
Wiring files touched: none
Tests run and result: document only; gate checks below, all pass.
- `grep -c '^## ' docs/product/20-explore-and-things-to-do.md` -> 10. Headings:
  ## Where this spec and the older docs disagree
  ## 1. The things-to-do model
  ## 2. Day parts and time windows, in city time
  ## 3. The one Explore request and reply
  ## 4. Reason codes and their sentences
  ## 5. Tilly's tool contracts
  ## 6. The consent map
  ## 7. Every table and route that changes
  ## Ten worked Asks
  ## Open points for the founder
- `grep -c '^### Ask' ...` -> 10
- `grep -n -i -E 'google page|instagram page|scrap' ...` -> 3 lines, each a refusal:
  21: ... Refused for Explore and Tilly: no route in this spec fetches an Instagram page, a Facebook page or a Google page ...
  400: | Never | Reads a personal account, Stories or anything logged in; fetches the Instagram page itself |
  539: **No route or job in this spec fetches a Google page, an Instagram page, a Facebook page, a TikTok page or an X page.** ...
- `grep -oE '2026120[0-9]{7}' ... | sort | uniq -d` -> empty (no duplicates). Ten migrations, 20261209122000 to 20261209125000.
Self-check against the brief:
- Seven parts in order: headings 1 to 7 above, in order.
- Ten worked Asks with request, reply and reasons: 10 "### Ask" headings; each has Words, Request, Tools, Reply, Reasons.
- Each migration with a unique timestamp: part 7 table; uniq -d empty; none on origin/main uses 20261209.
- Consent map: 7 data rows, one per signal in the pack's section 3h (onboarding taste; saves/Takes/plan wins/RSVPs/hides; follows and keep going to; friends; what you asked Tilly; distance; budget and group size).
- No social or Google page fetched by any route: forbidden-word check shows only refusals; part 5 lists refused hosts for every tool.
- Hand-over says finished and is pushed: this file.
Known limits: The plan rows name no migration timestamps, so the spec picks them (9 Dec 2026, 12:MM:00, MM = row number) and says so; row owners should confirm. Names of venues in the worked Asks are made up; prices and hours of public sights are illustrations.
What is left or risky: Open points in the doc: holidays copied from the warehouse into a new city_holidays table (pex25) is my proposal, not in the plan; place_follows is new (organiser follows wait for J3); docs 09 and 17 still describe vendor reads of social pages and a deep-search level 3, which this spec refuses, and should be updated by their owner.

## Founder said
nothing
