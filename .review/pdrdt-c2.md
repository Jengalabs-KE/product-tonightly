Check: 2
Fixed: 1
Still open: 1
Tests: pass | fail (not run yet; this is a first version from reading the diff)
1. [fixed] services/discovery/src/discovery/reddit_counts.py:161 (first read, script run still to come) `_content_words` takes words from `norm_name` and drops articles and one-letter words before the person check and the one-word count.
2. [still open] services/discovery/src/discovery/reddit_counts.py:149 (first read, script run still to come) The event rule only skips titles whose last word is in a new closed list (`EVENT_END_WORDS`). Event words that are already in `VENUE_WORDS` but not in that list (concert, market, fair, picnic, workshop, tea, rave, tour, carnival, mixer) look like they still let two-word generic titles count.
