Round: 2
Findings: 7
Blockers: 0
Majors: 2
1. [major] services/discovery/src/discovery/reddit_counts.py:144 Punctuation still gets person names and one-word names round the rules. `_person_like` splits the raw name and needs every word to be letters only, and the one-word count (line 157) uses `norm_name`, which turns punctuation into spaces. So a possessive one-word name, the usual Kenyan eatery form, becomes two words: "Wanjiru's" gives `wanjiru s`. It passes the one-word rule and is matched in any letter case. "My friend Wanjiru's birthday" counts for that place (checked). In the same way "J. Kamau", "John-Kamau", "JOHN-KAMAU", "Kamau, John" and "John Kamau." are all matched in any case ("my friend john kamau said hi" counts for "John Kamau."; checked). Fix: take the words from `norm_name`, drop articles and one-letter tokens (a possessive "s", initials), then run the person check and the one-word count on those words. Add tests for "Wanjiru's", "J. Kamau", "John-Kamau" and "Kamau, John".
2. [major] services/discovery/src/discovery/reddit_counts.py:160 The generic-title rule is a closed word list, so many common event titles still count. Matched (checked): "Salsa Night", "Open Mic Night", "Ladies Night", "Trivia Night", "Movie Night", "Game Night", "Reggae Night", "Afrobeats Night", "Rhumba Night", "Gospel Brunch", "Easter Brunch", "Pool Party", "Kids Party", "Book Club", "Live Band", "Stand Up Comedy", "Valentine's Dinner". So "salsa night tonight?" counts for a live event titled "Salsa Night" (checked end to end). The seven named titles are skipped, but this is the same failure as round 1. Fix: skip an event title of at most two content words (after the step in finding 1) whose last word is an event word (night, nights, party, brunch, dinner, lunch, session, sessions, social, show, festival, tasting, screening, band, club, quiz, gig). Test the list above. "Sunset Jazz Picnic" (three words) must still count.
3. [minor] services/discovery/src/discovery/reddit_counts.py:547 The alert fires only when `failures == alert_after_failures`. If the count is already past the threshold and no alert is open, that outage never alerts. This happens when `alert_after_failures` is lowered in the city file during an outage (failures 4, threshold changed from 5 to 3: five more failed runs, 0 alerts; checked) or when another source's run closes the alert (finding 4). Fix: keep an `alerted` flag in the state file. Alert when `failures >= threshold` and the flag is not set, set it after the alert, and clear it on a good run.
4. [minor] services/discovery/src/discovery/cli.py:462 `book.resolve(key, set(), now)` does not close only this source's alert. `AlertBook.resolve` also closes every open key that starts with `key + ":"`. A good run of `reddit:nairobi` therefore closes the open alert of a source named `reddit:nairobi:<anything>`. Checked on an in-memory `discovery_alerts` table: 2 rows resolved, `reddit:kenya` untouched. That source's failure count stays past the threshold, so with finding 3 its outage then goes silent. Only one Reddit source ships, so this is an edge case. Fix: resolve the exact key only (a plain `update ... where key = ? and resolved_at is null`), or refuse `:` after the city part of a Reddit source id.
5. [minor] services/discovery/src/discovery/reddit_counts.py:113 `one_word_names` is not checked for type. A number or `true` makes `Settings.from_source` raise `TypeError`. That call comes before the `enabled` and terms checks, so even a switched-off source's run crashes with a stack trace and no clear message (checked). A bare string such as `"Mawingu"` becomes a set of single letters and is ignored without a word. No call is made in either case. Fix: accept only a list of strings. Treat anything else as empty and say so in the report.
6. [minor] services/discovery/src/discovery/reddit_counts.py:177 The shared-name rule groups items by `norm_name`, which keeps a leading "The". "Kipepeo Bar" and "The Kipepeo Bar" are not seen as shared, and both match "the kipepeo bar", so one mention counts for both items (checked). Differences only in case, spacing or punctuation are caught (checked). Fix: group by the content words, with articles dropped.
7. [minor] services/discovery/src/discovery/reddit_counts.py:145 The new rules skip real venue and event names that were counted before. `_person_like` now case-folds and drops only "the", "a" and "an". So "Blankets and Wine", Nairobi's best-known music event, now reads as a person's name and is skipped; before the fix it was counted. Every one-word venue (for example "Carnivore", "Tribeka", "Talisman", "Habesha" and "The Alchemist") is skipped while the shipped `one_word_names` is empty. Skipping is the safe direction, but the README does not say that well-known venues go uncounted. Fix: drop all six `ARTICLES` before the person check. Say in the README that one-word venues are not counted until listed. Fill `one_word_names` when the terms gate is opened.
Tests: pass
Verdict: fix needed

## The three round 1 majors

- **Major 1 (failure alert never resolved): fixed.** Six failures gave one alert. A good run then called resolve with `reddit_counts_failing:reddit:nairobi`, and three more failures gave a second alert (checked with my own script, not only the new test). Other cases:
  - The alert call itself raising: the state file is not saved, so the next failed run reaches the threshold again and retries. Good.
  - A good run with no open alert: resolve is called and does nothing.
  - `--dry-run`: no state, no alert and no resolve, because `_after` is not called.
  - A closed gate between failures: the count is kept, and the third real failure alerts.
  - A rate-limit header stop counts as a good run and resolves. This is unchanged in meaning.
  - On SQLite there is no `discovery_alerts` table, so resolve does nothing and only the notify-once rule applies. The state file resets on recovery, so a second outage alerts again.
  - The `AlertBook.resolve` call matches its real signature `(key_prefix, still_open, now)`. With `still_open = set()` it also closes keys that start with `key + ":"` (finding 4).
  - A state file already at or past the threshold sends nothing more (finding 3).
- **Major 2 (generic titles counted as names): partly fixed.** All seven titles from round 1 are skipped ("a generic title"). Names shared by two items, including ones that differ only in case, spacing or punctuation, now count for neither. Not fixed: the rule is a word list, and many other common event titles still count (finding 2). A leading "The" also defeats the shared-name check (finding 6). Distinct real names that should count still do: "Kipepeo Rooftop Bar", "Sunset Jazz Picnic", "Java House", "Brew Bistro", "Geco Cafe", "Sarit Centre", "Pizza Inn", "The Alchemist Bar". Some are now lost (finding 7).
- **Major 3 (person names get round the rule): partly fixed.** "JOHN KAMAU", "john kamau", "The John Kamau", "John  Kamau" (double space), "Joséphine Kamau", "Wanjiru", "Mwangi", "Ochieng" and "The Wanjiru" are all skipped. "My friend Wanjiru said..." counts nothing. Not fixed: punctuation, above all the possessive "Wanjiru's" (finding 1). `one_word_names`:
  - It only lets a name through when someone lists it by hand. The check is by name, for the whole source, not by item.
  - Listing a first name such as "Wanjiru" would count "My friend Wanjiru said...". That is the meaning of an explicit allow list, not an accident. Matching stays exact-case.
  - A wrong type crashes the run or is ignored (finding 5). It cannot open the gate or let a name through.

## Other questions

- **Privacy:** unchanged. Skip reasons and the report carry counts only, never names or text. No username, text or link is stored or logged. The privacy test (`FORBIDDEN`) still passes.
- **Terms gate:** unchanged and still strict (`is True`). The only new path before the gate is the `TypeError` in finding 5. It makes no call.
- **No double counts:** re-runs still replace whole days; that code is not touched. One mention can still count for two items when their names differ only by a leading "The" (finding 6).
- **Round 1 minors and lows (4 to 11):** none made worse. Finding 8 ("The Alchemist") is now skipped as a one-word name instead of as a person-like name, so it is the same.
- **Ruff claim:** true. Base `6cebbda5` and head `6fa9d7d6` both give the same 12 errors on the three changed Python files, with the same codes. The only shift is line numbers. No error was added.
- **Changed test expectations:** they are right and hide no lost match.
  - `city()` now allow-lists "Mawingu" for every run test. That keeps `EXPECTED` unchanged, and the shipped city file stays empty.
  - The new reasons in `test_matching_rules` ("a generic title", "a one-word name") match the new code.
  - `EXPECTED` itself is unchanged.
  - Gaps: no test covers punctuation in person names, the possessive form, a leading "The" in shared names, or a wrong `one_word_names` type.

## Tests run here

`timeout 900 uv run pytest -p no:warnings -o addopts="" tests/test_reddit_counts.py tests/test_schedule.py tests/test_cli.py`: `54 passed, 10 skipped in 0.79s`. The skips are Postgres-marked. No network was used and no Reddit call was made.

My checks above were run with throwaway scripts in the session scratchpad, which are not committed. They used the test file's fake Reddit transport and an in-memory SQLite `discovery_alerts` table.

Not run (no database, by design): the `-m postgres` tests in `tests/test_reddit_counts.py` (`test_postgres_rerun_and_purge`) and `tests/test_schedule.py`, and the resolve call against a real Postgres `discovery_alerts` table.
