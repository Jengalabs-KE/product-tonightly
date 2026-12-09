# Check: pdwpv round 2 major, after part fix2

Reviewer: a fresh session that did not write this code and did not review round 1 or 2. Model: opus, effort: high.
Read: `git diff d6d489b4..0cad5f47` (the fix2 diff only), the round 2 report, and the unchanged code the fix calls
(`cmd_link`, `apply_links`, the client's `get_json`, `tiles`, `parse_geosearch`, the schema of `public.places` and
`public.events`).
Status of this file: draft, tests not yet run.

Check: 2
Fixed: 1
Still open: 0
Tests: pass
1. The round 2 major (`wikiviews.py:166` / `wikiviews_link.py:303`): fixed (draft view, tests still to run).

Draft notes, to be replaced by the final answer:
- Ended, closed or removed items are dropped whatever the search found (`INELIGIBLE_SQL`, `wikiviews.py:344`;
  rule 1 in `reconcile`, `wikiviews_link.py:335`). Reads correctly against the schema.
- A full circle is split into four circles that cover it (`split_circle`, `wikiviews_link.py:287`); only circles still
  full at the limit protect, and only items within the link distance of them (`_near_full_circle`).
- A rename applies from any answer (`wikiviews_link.py:342`) and the update keyed on page id keeps the row and views.
- Partial unique indexes: `on conflict do nothing` (no target) still matches them; reactivation clashes are caught.
