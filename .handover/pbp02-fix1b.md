Status: finished
Model and effort I ran as: sonnet, medium
What I did: Family 4 now counts a stored field only when its winning source is not the venue; venue-sourced values show as family 5 "The venue says" until an independent source or a team check agrees.
Added "The family 4 rule" (venue vs independent vs unknown source; same value; differing values; venue events) and six pbp46 required tests in doc 21 part 7.
Updated the part 4 rows and evidence line, part 5 late-night, cheap-eats and a general note, part 6 rows 4 and 5, part 7 Fact and aging text, the part 10 pbp46 row, and examples G2 and G3.
Files changed: docs/product/21-trending-and-good-for.md, .handover/pbp02-fix1b.md
Wiring files touched: none
Tests run and result: `git diff --check` printed nothing. Documents only; no test suite.
Self-check against the brief:
- Venue hours alone never make Late night a Fact: pbp46 test 1; walk: Friday 01:00 set by venue, no other source, so the value is venue-sourced, family 5, level Hidden (G2 "Kito Grill").
- Venue price alone never makes Cheap eats: pbp46 test 2; KES 900 entered by the venue is family 5 only, Hidden.
- Independent source or team check still gives a Fact: pbp46 test 4; open map data says open till 01:00 Fridays within 30 days, so family 4 counts and Late night is a Fact (G2 "Mvua Rooftop", OpenStreetMap till 03:00).
- Step 4 search ("stored field", "Hard fact", "venue says", "family 4"): hits at lines 161, 192, 202, 209, 211, 215, 230, 231, 237-244, 263-268, 276, 284, 466, 537, 538, 543 all agree with the new rule; line 574 "The venue says yes" is ordinary prose about a booking reply. No hit still says any sourced stored field counts.
- Diff touches only the doc, this hand-over: checked with git diff --name-only.
- Hand-over says finished and is pushed.
Known limits: The doc does not name the exact `sources.key` of the claim console; it says "the claimed venue or its staff through the console, or a feed the venue itself pushes". Where provenance has no source for a field, the doc says it is not independent and makes no Fact. Same value from both sources: the independent row counts. Different values: no Fact.
What is left or risky: The minors and lows of `.review/pbp02-r1.md` are not touched, as the brief says. Build must make sure `place_field_values` records a source for every field a chip reads (hours, price, group size); otherwise those chips stay hidden.

## Founder said
nothing
