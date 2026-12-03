# The coverage test: how much of a real weekend does the hub show?

**What you get:** three numbers for one Nairobi weekend.

- **Share covered:** of what really happened, how much was in Plansy.
- **Hours to live:** how long after it was announced Plansy showed it.
- **Wrong items per 100:** of what Plansy showed, how much was wrong.

You make two files by hand and run one command. The tool reads those two files and prints. It does not touch the database or the web.

```bash
python3 ops/tools/coverage.py LIST.csv HUB.csv
```

Try it on the made-up sample (all names in it are invented):

```bash
python3 ops/tools/coverage.py ops/tools/tests/fixtures/coverage-sample.csv ops/tools/tests/fixtures/coverage-sample-hub.csv
```

## Make the real list (`LIST.csv`)

This is the "true list": what was really on in Nairobi that weekend.

1. **Pick the weekend** and the hours that count, for example Friday 17:00 to Sunday night. Write them down and keep the same rule next time.
2. **Do not look at Plansy while you collect.** A list copied from the hub, or only from the places the hub already reads, makes the score look better than it is.
3. **Collect** events and nights out that a group could go to.
4. **Look only where we may read:** venues' and organisers' own websites, ticket sellers' public event pages, posters you see in town, printed and online listings, newsletters and partner mail we already get. Do not use Google, Instagram, Facebook, TikTok or X pages. Do not sign up for anything, pay for anything or get past a login or a block.
5. **Write facts only:** name, place, day, time and a link. Do not copy descriptions or posters.
6. **No personal data.** No names of private people, phone numbers or email addresses, in any column. Leave out private parties.
7. **One row per event per day.** A market on Saturday and Sunday is two rows.
8. **Check again on Monday.** If something was called off, keep the row and set `status` to `cancelled`.

Start the file with this line, exactly:

```
id,title,venue,date,start_time,announced_at,status,source_url,notes
```

| Column | What to write | Needed |
| --- | --- | --- |
| `id` | Your own short code, different on each row: `T01`, `T02`. Not the word `none` | yes |
| `title` | The event's name | yes |
| `venue` | The place's name | no, but matching is better with it |
| `date` | The day it starts, `2027-01-15` | yes |
| `start_time` | 24-hour, `19:00` | no |
| `announced_at` | The first time it was made public that you can see a date and time for: `2027-01-11 10:00`. If you cannot see one, leave it empty. Never guess | no |
| `status` | `on`, `cancelled`, or empty (means `on`) | no |
| `source_url` | Where you saw it. For people to re-check; the tool does not open it | no |
| `notes` | Anything about the row. Not used in the numbers | no |

## Make the hub file (`HUB.csv`)

This is what a person using Plansy could see for the same weekend. There is no export for it yet, so fill it from what the app and the admin console show. List **only items that are live** (visible to users), one row each, all of them for that weekend, not only the ones you recognise. Leaving rows out hides wrong items.

First line, exactly:

```
hub_id,title,venue,date,start_time,live_at,true_id,check
```

| Column | What to write | Needed |
| --- | --- | --- |
| `hub_id` | The item's id in the hub, or your own code; different on each row | yes |
| `title` | The name the hub shows | yes |
| `venue` | The place the hub shows | no |
| `date` | The day the hub shows, `2027-01-15` | yes |
| `start_time` | The time the hub shows, `19:00` | no |
| `live_at` | When a user could first see it: `2027-01-11 16:00`. Leave empty if you do not know | no |
| `true_id` | Normally empty. To correct the matching: the `id` from your list, or `none` for "this is not on my list" | no |
| `check` | Your own verdict: `ok`, `wrong` or empty | no |

**Times.** A time without a zone is Nairobi time. A time copied from the database may carry its zone, such as `2027-01-11 13:00:00+00`; that is read correctly.

**Saving from a spreadsheet:** choose "CSV UTF-8". Check the dates stayed as `2027-01-15`.

## Run it, then check what it asks

1. Run the command.
2. **Fix broken rows.** Each is named with its file and line number. No score is printed until all are fixed, so no row is dropped unseen.
3. **Read the "Matched" list.** If a pair is not the same event, set that hub row's `true_id` to `none` or to the right id. If a "Missed" event is in fact in the hub, set its `true_id`.
4. **Judge the "Not judged" items.** These are in the hub and not on your list. Open the source for each. If the event is real and its facts are right, set `check` to `ok`. If it is fake, over, or any fact is wrong, set `wrong`. While any are left, the result says **PROVISIONAL**.
5. **Clear venue spellings.** If "Wrong hub items" names a venue that is the same place written another way (such as "KICC" and its full name), set that hub row's `check` to `ok`. If the pair is not under "Matched", set `true_id` too.
6. Run it again. That is your scorecard.

Keep real lists **outside this repository**. Write the three numbers, the weekend and the date you ran it where the team records results.

## What each number means exactly

**Share covered** = listed events that went ahead and have at least one matched hub item, divided by listed events that went ahead, times 100. Cancelled rows are not counted. An event shown with a wrong time still counts as covered; the mistake counts under wrong items.

**Hours to live** = `live_at` minus `announced_at`, in hours, for each covered event that has both. If the hub has the event twice, the earliest `live_at` is used. The headline is the **median** (the middle value); the mean and the slowest are printed too, with how many events it was measured on. Events with a time missing, or with `live_at` before `announced_at`, are left out and named under "Notes".

**Wrong items per 100** = wrong hub items divided by judged hub items, times 100.

A hub item is **judged** when it is matched to your list, or you set `check` to `ok` or `wrong`. It is **wrong** when any of these is true:

- it is matched and its date differs from your list;
- both give a start time and the times differ;
- both give a venue, the venues differ and `check` is not `ok`;
- your list says the event was cancelled;
- it is a second copy of an event already matched;
- you set `check` to `wrong`.

For matched items your list decides, with one exception: `check` = `ok` says the two venue names are the same place, and clears the venue difference only. A different date or start time, a cancelled event or a second copy stays wrong with `ok`, and the row is named under "Notes". If the hub was right and your list was not, correct your list. An empty time or venue on either side is not counted as wrong.

When a number cannot be worked out (an empty list, nothing matched, no times), the tool says "not measurable" instead of a number.

## How matching works

A hub item with `true_id` set follows it. Otherwise titles are compared word by word, ignoring capitals, accents, punctuation, small words (the, at, of) and "Nairobi". A hub item and a listed event match when:

- **same venue**, at least 60% of the words shared, and the days at most 2 apart; or
- **one venue empty**, at least 80% shared, and the same day; or
- **different venues**, at least 80% shared, the same day and the same start time.

A venue is the same if the words are equal, or all the words of the shorter name are in the longer one. A shorter name of one word must also be the first word of the longer one (after small words are dropped): "Alchemist" is "Alchemist Bar", but not "Old Alchemist Bar". When no word rule can join two names of one place, set `true_id` if the pair did not match, and `check` to `ok` to clear the venue difference. Same-day pairs are made first, and each listed event takes one first match. Another item that matches it on the same day is a second copy. Only then are items with a different day paired with events still unmatched.

Matching is simple on purpose. It can miss a renamed event or pair two with alike names, so always read the "Matched" and "Missed" lists.
