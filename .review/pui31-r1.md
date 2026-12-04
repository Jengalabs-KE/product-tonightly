Round: 1
Findings: 9
Blockers: 0
Majors: 1
1. [major] docs/product/20-explore-and-things-to-do.md:322 (also Ask 11, about :849) The spec puts `goodfor.match` in the card's why-line and never mentions the pill. Doc 21 part 4 ("The pill") says the matching good-for reason is shown as the pill and is not repeated in the why-line; the UI plan (line 229) says a good-for tag is not drawn on the card. The three disagree, Ask 11 would show differently under doc 21, and neither spec 20 nor the hand-over lists it, so `pui32` and `pui33` must guess. Suggested fix: state which rule holds for a card, make Ask 11 follow it, and list the difference under the open points.
2. [minor] docs/product/20-explore-and-things-to-do.md:322 The reason row says never on a card with any warning flag. The rules bullet in part 4 and doc 21 name three ("Sold out", "Cancelled", "Not re-checked yet"). A card flagged "Hours may be out of date" gets two answers. Suggested fix: name the same flags in both places.
3. [minor] docs/product/20-explore-and-things-to-do.md part 8 ("Likely is not enough") `filters.includeLikely` is relied on but has no row in the part 3 request table, and part 8 says an unknown field makes a request invalid. Suggested fix: add the row, or say it is not accepted yet.
4. [minor] docs/product/20-explore-and-things-to-do.md:340 In the day order "right after the Time group; in the day order, right after `time.day_part`" puts the good-for line ahead of the weather group and the other time codes. The builder asks for this to be confirmed in the hand-over only; the spec states it as settled. Suggested fix: add it to the open points.
5. [minor] docs/product/20-explore-and-things-to-do.md (open points) The build plan row `pui32` tests `filters.goodFor: dates` and the reason "Good for dates"; the spec says `date_night` and "Good for date night". This is in the hand-over but not in the spec, which is what the `pui32` builder reads. Suggested fix: list it in the spec's open points and correct the row when the plan is next changed.
6. [minor] docs/product/20-explore-and-things-to-do.md part 8 ("When it switches on") While a tag is off the filter is silently ignored, and nothing in the reply says so, so a client cannot tell unfiltered results from filtered ones (for example one of two keys off). Suggested fix: add a reply field that names the filters applied, or reject an off key.
7. [low] docs/product/20-explore-and-things-to-do.md:646 The "if overridden, drop" note leaves out the pointer under the title, the Fit-group entry, the "warnings win" sentence, the three open points and the "Eleven worked Asks" heading.
8. [low] docs/product/20-explore-and-things-to-do.md part 8 (tag table) Doc 21's rule that a place in the kids category never gets `date_night` is not carried over. Suggested fix: add it, or say doc 21's "Never" column applies.
9. [low] docs/product/20-explore-and-things-to-do.md:340 `goodfor.match` is only built when the request names the tag, so its stated place as "first in the Fit group" can never apply.
Tests: pass
Verdict: fix needed

Reviewed: `git diff origin/main...origin/oracle/pui31` at 1c12ea6b.

Checks (docs only; no automated tests apply)
- `git diff --stat`: only `.handover/pui31-build.md` and spec 20.
- `git grep` of tag keys and slugs: `date_night` / `good-for-dates`, `work_drinks` / `work-drinks`, `birthdays` match doc 21. `goodfor.match` is not in doc 21, which calls it `goodfor.tag` (listed by the builder).
- Round 1 was earned: the diff check, self-check and known limits are in the build hand-over.
- Done when: `filters.goodFor`, the tag set, the reason and its sentence, the worked Ask and the Q8 line are there. Sundowners has no tag or source, and the spec says so.
- The four existing chips are not changed.

Model: Sonnet 5.5 (the brief asks for opus, high). Run on the Mac, read only.

## Founder said
nothing
