Round: 1
Findings: 5
Blockers: 0
Majors: 0
1. [minor] ops/activities/README.md:47. The removed Brown's row is still named: "Map points ... From the cited page's own HTML: ... Garden City Mall, Brown's and Westgate". No row cites Brown's any more. Fix: take "Brown's" out of that list.
2. [minor] ops/activities/nairobi.csv:66 (Mr. Pang). The row stores the KES 5,000 minimum spend as `price_min_kes=5000,price_max_kes=5000`. The column means "lowest and highest price one head pays"; a minimum spend is a floor, so the highest is not 5,000, and nothing in the row says the figure is a minimum spend. Only the README prose says so, and the loader does not read prose. The validator needs both or neither, so the format cannot hold a floor alone. Fix: name it for Nilay (a price-basis column, as `hotel-offers.csv` has `price_basis`, or leave the price empty and keep the note); until then do not show 5,000 as a price.
3. [minor] .handover/plmn10-fix1.md:15 (finding 5). GP Karting is left out "for want of a sourced map point". That is not one of the reasons the fix brief allowed for naming instead of doing (founder decision, database change, new dependency, file outside the list). Every other point came from Overture, and the earlier check (pex05-c2) read Overture's public bucket without a key. Fix: look up the GP Karting point in Overture, or say what stopped the look-up.
4. [minor] ops/activities/README.md:3,54 and nairobi.csv:68. The new Hudson Tavern row has `checked_on 2026-12-04`, but the README still says the list is "67 rows on 3 Dec 2026" and "On 3 Dec 2026 every `source_url` was fetched". The README's map-point rules name mall points, not a hotel point copied from another row. Fix: say one row was read on 4 Dec, and that the two JW Marriott rows share the hotel's point.
5. [low] ops/activities/README.md:27,41,49. Row numbers are stale (left from pex05-c2 item 9, in a paragraph this diff edits): "row 51" is now the horse-riding row (NCAI is line 46); "row 27, the soft play" is line 24. Fix: name the venue, not the row.
Tests: (running)
Verdict: minors only (provisional)

Rows are line numbers of `ops/activities/nairobi.csv` (line 1 is the header).

Work in progress: page checks and tests still to come.
