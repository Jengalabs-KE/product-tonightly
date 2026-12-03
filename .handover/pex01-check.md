Status: finished
Model and effort I ran as: sonnet, low
What I did: Read the provider pages for 6 named licences and limits. Fetched robots.txt and terms for 25 Nairobi sites and wrote one facts note with a verdict per row.
Files changed: knowledge/research/2026-12-explore-source-facts.md (new), .handover/pex01-check.md
Wiring files touched: none
Tests run and result: none (note only). Plansy DB tests cannot run on the Mac (no PostGIS). `grep -c '^|'` on the note = 36 (7 licence rows + 25 site rows + 2 header rows + 2 separator rows). `git diff --stat origin/oracle/pex01`: the note (+49) and this hand-over file only.
Self-check against the brief:
- Every [U] item has a row with licence, limit and date: yes, section A (Wikidata, Wikivoyage, Overpass, MET Norway, Ticketmaster, Eventbrite, free model tiers).
- 25 sites each have a robots.txt and a terms result: yes, section B has 25 numbered rows.
- Every row has a yes/no/ask the founder verdict: yes.
- No login, account or sign-up used: true. Plain logged-out reads with an honest User-Agent. No Google, Instagram, Facebook, TikTok or X page fetched.
- Only the note is changed (plus this hand-over): yes.
Known limits:
- Free model tiers row is "ask the founder" with nothing checked, because the brief bars naming AI vendors in files.
- Ticketmaster and Eventbrite terms were not read in full; only the limits pages. Ticketmaster Kenya coverage was not re-checked.
- Few sites were named in the pack and the sources file on main has no theatres, museums, malls or cinemas, so I chose 25 by type. Several addresses gave no answer (possibly wrong addresses); they are marked could not be read.
- Terms search was automatic (homepage links, then /terms paths); a real terms page may exist that it missed.
What is left or risky: A person should confirm the unreachable addresses (national theatre, Karen Blixen, city parks) before pex19.
Blocked on (only if blocked): n/a

## Founder said
nothing
