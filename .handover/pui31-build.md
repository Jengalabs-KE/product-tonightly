# pui31-build hand-over (attempt 1)

Status: finished

## Model and effort

Sonnet, effort high.

## What I did

Added good-for occasions to the Explore spec (`docs/product/20-explore-and-things-to-do.md`), taking Q8 as (b) by the plan's default. Nilay has not answered Q8. The Q8 line is at the top of the new part 8, and a pointer sits under the title.

- **Request table (part 3):** a `filters.goodFor` row beside `filters.setting`. Up to 2 keys from doc 21's ten tags. An item stays only when it holds each tag at Fact, Checked or Strong (doc 21, part 7).
- **Reason code (part 4):** `goodfor.match`, sentence "Good for {tag label}" (for example "Good for date night"). Shown when the request names the tag and the level is Fact, Checked or Strong. Never for Likely, never on a warned card. Personal? No. It sits first in the Fit group, and moves up to just after the Time group when the request names the tag. The "warnings win" rule now names it.
- **New part 8, "Good-for occasions (beta+1)":** the Q8 line; when it switches on (beta+1, after the first Explore is live; the four existing chips are untouched); the tag set by chip, using doc 21's ids word for word (`date_night` / `good-for-dates`, `work_drinks` / `work-drinks`, `birthdays` / `birthdays`); where each tag comes from (doc 21 parts 5 and 6: Take picks, what groups did, events at half weight, things to do: none); how `filters.goodFor` works; Tilly; what changes in the build (no migration; `pui32` server, `pui33` chips).
- **Ask 11 (worked Ask):** "date night tonight in kilimani, under 3k": request, reply, reasons and a Likely item left out. Venue names are made up and in quotes. The heading "Ten worked Asks" is now "Eleven worked Asks".
- **Open points for the founder (spec 20):** three short bullets (Q8 default, the reason's two names, Sundowners and things to do).
- No new tag set was made. No doc 21 change. No code, no network, no spend.

## Files changed

- `docs/product/20-explore-and-things-to-do.md` (95 lines changed: 92 added, 3 replaced)
- `.handover/pui31-build.md` (new)

`git diff --stat` against the base shows only these two files (pasted at the end of this file).

## Self-check

- Every tag named in spec 20 exists in doc 21 with the same key and slug: `date_night` / `good-for-dates`, `work_drinks` / `work-drinks`, `birthdays` / `birthdays`. Checked by reading doc 21 part 5.
- `goodfor.match` has its sentence, its "shown when" and its "Personal?" column (No).
- `filters.goodFor` has its row in the request table.
- Each tag has a source, and I say plainly where it has none (things to do; Sundowners).
- Ask 11 shows the request, the reply and the reasons, with made-up venue names in quotes. Its counts ("11 Takes", "4 date plans") are illustrations, as doc 21's examples are.
- The Q8 line is the first line of part 8, in the words the brief gave.
- No Claude mention in the spec text. Plain English, short sentences.
- **Not done:** no review round (rule 7). The row says "a review finds no blocker or major"; that is a separate step.

## Open for Nilay

I did not settle any of these. Each is a difference between doc 21 and the UI plan, or a gap.

1. **Q8 itself.** Taken as (b), the plan's default. If you answer (a), part 8 and its marked rows are dropped (the note at the top of part 8 lists them).
2. **Sundowners has no tag in doc 21.** The plan lists Dates, After work, Sundowners, Birthdays. Doc 21's ten tags have no sundowner. Spec 20 does not add one. Spec 20 already has sundowner facts (the `sundowner` day part, `best_at`, the "Views and sundowners" kind), but these are not tag evidence. Choices: add an eleventh tag to doc 21 (with a source), drop the chip, or keep it as a day-part filter.
3. **Chip names differ from doc 21's labels and keys.** Plan "Dates" is doc 21's "Date night" (`date_night`). Plan "After work" is doc 21's "Work drinks" (`work_drinks`; the Take tag `after-work` counts there at half weight). The `pui32` test in the plan says `filters.goodFor: dates`; doc 21's key is `date_night`. The reason sentence uses doc 21's label ("Good for date night", "Good for work drinks"), not the chip's.
4. **The four existing chips overlap doc 21 tags.** Kids / `families` (the chip uses the fact field `filters.kids`), Groups / `big_groups` (the chip uses a head count; the tag means 8 or more), Outdoors / `outdoor` (chip: `filters.setting`), On a budget / `cheap_eats` (chip: a price cap; the tag is food and drink at or under KES 1,000 a head). I kept the four on their fields, as the brief says. Doc 21's `live_music`, `late_night` and `quiet_talk` have no chip.
5. **Things to do and events.** The row asks for a tag set on places, events and things to do. Doc 21 gives things to do **no source** for any of the three tags, and events only the venue's level at half weight (its own example G3 says that is often not enough). So today these chips match places only. Doc 21 would need a change to fix that.
6. **Two names for one reason.** Doc 21 calls it `goodfor.tag`; the plan and the brief call it `goodfor.match`. Same sentence. Also a difference in when it shows: doc 21's `goodfor.tag` shows whenever the level qualifies; spec 20's `goodfor.match` shows only when the request names the tag. One name should go.
7. **Doc 21 already adds `filters.goodFor` to doc 20's request** (its parts 7 and 10, with `filters.includeLikely`, `filters.trendingOnly`, `prefer.*` and the card's `goodFor` and `pill`). Spec 20 now has the `filters.goodFor` row, worded the same. The other fields are still only in doc 21.

## What is left or risky

- **Doc 21 may need these changes (I did not touch it):** a Sundowners tag, or a decision to drop it (point 2); sources for things to do (point 5); one name for the reason (point 6).
- **The switch.** I used the on/off of each tag's row in doc 21's `good_for_tags` as the beta+1 switch. Doc 21 names that column but does not say what it does. `pui32` should confirm it, or doc 21 should say.
- **While a tag is off,** `filters.goodFor` ignores it, and Tilly's intro does not claim the filter ran. The exact wording for the person is for `pui32` and Tilly's rows.
- **Day order.** Doc 21 says `goodfor.match`/`goodfor.tag` moves "right after the Time group". In spec 20's day order I read that as right after `time.day_part`. Please confirm.
- **Not mirrored from doc 21:** the card fields `goodFor` and `pill`, `filters.includeLikely` as a table row, `filters.trendingOnly` and `prefer.*`. The brief said to add only `filters.goodFor`.
- **No review round has run** on this change.

## Founder said

(nothing yet)

## git diff --stat

Against the base 0459d4ce (this hand-over's own line count moves a little with each edit):

```
 .handover/pui31-build.md                    | 71 +++++++++++++++++++++
 docs/product/20-explore-and-things-to-do.md | 95 ++++++++++++++++++++++++++++-
 2 files changed, 163 insertions(+), 3 deletions(-)
```

Only the two allowed paths changed.
