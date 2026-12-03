Status: finished
Model and effort I ran as: sonnet, low
What I did: Merged the pex02 spec (it names no columns, so the default column list was used). Wrote 120 rows and a README. No pages were fetched: rows are from general knowledge, unverified.
Files changed: ops/activities/nairobi.csv, ops/activities/README.md, .handover/pex05-list.md
Wiring files touched: none
Tests run and result: `python3 ops/tools/opscheck.py validate`: FIX: 8 data files checked, 1 problem(s) (activities/nairobi.csv: unknown CSV, add it to SPECS). It does not cover this file; I did not add a rule (separate row). Row count 120 (grep -c . gives 121 with header). Counts: day 88, night 40, kids 74, free 30, empty source_url 0. No DB tests; none apply.
Self-check against the brief: 120 rows + header line: yes. Targets met: yes (counts above). Source link on every row: yes, but many are the generic Wikivoyage Nairobi page, not an operator page, and none were fetched or checked. No copied text: all lines are my own; the 10-row reviewer spot-check has NOT been done.
Known limits: checked_on empty, confidence 0.3 everywhere; many rows are generic and need a named operator; URLs not verified to load; the data rule's operator-page sourcing is only partly met. Does not meet the "from operators' own pages" intent yet.
What is left or risky: a person (or a fetch session) must verify rows, name operators, and replace generic URLs; validate rule for this file; reviewer spot-check.
Blocked on (only if blocked): n/a

## Founder said
nothing
