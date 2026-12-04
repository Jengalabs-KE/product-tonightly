# Good-for word list

Words and phrases that tell us a review or a note says a place is good for a tag, or is not. Used to read our own Takes and text (spec: `docs/product/21-trending-and-good-for.md`, part 7).

## The file

`lexicon.csv` has four columns: `tag, polarity, lang, phrase`.

- `tag`: one of the 10 tags below, or `all` for negation words and intensifiers.
- `polarity`: `for` (the phrase says it suits), `against` (the phrase says it does not), `negation` ("not", "hakuna") or `intensifier` ("too", "sana").
- `lang`: `en` English, `sw` Swahili, `sh` Sheng.
- `phrase`: lower case, short, no punctuation that matters.

The 10 tags (decision 20, option a): date_night, big_groups, birthdays, work_drinks, families, cheap_eats, live_music, late_night, quiet_talk, outdoor. Each has 25 or more `for` and 8 or more `against` phrases, with every language in both.

## How a reader should use it

- A `negation` word just before or after a `for` phrase turns it into `against` ("not romantic", "hakuna faragha").
- A matched phrase is read whole. Some `for` phrases hold a negation word of their own ("did not break the bank", "hakuna kelele"). The negation scan looks only outside the matched phrase, so these stay `for`. `check.py` prints a warning (it does not fail) for each such phrase, so a person can look again.
- An `intensifier` ("too", "sana") changes the strength only; it never turns a phrase around on its own.
- A phrase is a hint for a Take or a note of our own. It is never a fact and never shown to people.

## The one place to change the tags

`TAGS` at the top of `check.py`. Decision 20 says the 10 now; "watching the game" and "working from here" come after a month of Takes.

## Check

```
python3 ops/goodfor/check.py
python3 ops/tools/opscheck.py validate
```

The check refuses missing languages, too few phrases, unknown tags, duplicates and phone- or email-shaped text. No personal data in this file (repo rule 2).

Swahili and Sheng entries are a first pass. A native speaker should review them before they are relied on.
