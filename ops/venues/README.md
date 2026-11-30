# Top-500 venue checklist

**What it is for:** by 28 Feb 2027 a person has checked the 500 Nairobi venues groups are most likely to pick. Each one is real, open, in the right place, with the right hours and a way to book. Twenty of them have said yes to WhatsApp booking (B38).

**Who uses it:** the founder and the desk from 11 Jan, the curator from 1 Feb, the venue lead for claims and opt-ins.

## Files

| File | What it is |
| --- | --- |
| `select-candidates.sql` | Read-only query (runs in a read-only transaction). Ranks every live Nairobi place in our database by how complete its open data is. Website, phone and hours count only from Overture, OpenStreetMap, claims and our own checks (per-field provenance), never from vendor, Google, partner or public-page values |
| `quotas.toml` | How the 500 split by area and category, and the weekly targets |
| `top500-checklist.csv` | The checklist. One row per venue. Empty until the first run against the database |

## Build the list (once, then top up)

```bash
psql "$DB_URL" -X --csv -f ops/venues/select-candidates.sql > /tmp/candidates.csv
python3 ops/tools/opscheck.py checklist ops/venues/top500-checklist.csv --from /tmp/candidates.csv
```

- The tool fills each area's quota by category, best score first. If an area runs short in one category, its best other venues fill the gap.
- Running it again **keeps every row and its progress**. It only adds venues where a row was dropped (closed, not found, duplicate, skipped), so the list stays at 500 live venues.
- The curator may reorder by hand (change `rank`) and swap a venue that obviously matters more. Note why in `notes`.
- Keep `/tmp/candidates.csv` out of git. It is a working file.

**Why open-data completeness, not popularity:** we have no lawful popularity signal yet (buzz, B46, comes later). A venue with a website, a phone and hours in open data is usually an established business. The curator's local knowledge corrects the rest. Expect to swap 10–20% by hand [A].

## Columns

| Column | Values | Rule |
| --- | --- | --- |
| `rank` | 1… | Order of work. Lower first |
| `place_id` | UUID | Our place ID. Never a Google ID |
| `name`, `category`, `subcategory`, `area`, `score` | From the query | Fix the name in the console (X2), not only here |
| `status` | `todo`, `in_progress`, `checked`, `fixed`, `closed`, `not_found`, `duplicate`, `skip` | `checked`: all correct. `fixed`: something was wrong and is now corrected in the console. `closed`, `not_found`, `duplicate`: also done, and the tool tops up a replacement. `skip`: out of scope (for example an office canteen) |
| `exists` | `y`, `n`, `?` | Is it there, at this pin? |
| `trading_status` | `open`, `closed_temporarily`, `closed_permanently`, `opening_soon`, `unknown` | Closures need two signals (doc 16) |
| `hours_checked` | `y`, `n`, `?` | Hours in the console match what the venue says today |
| `contact_checked` | `y`, `n`, `?` | The business phone or WhatsApp works and is the venue's own |
| `website_checked` | `y`, `n`, `?`, `none` | Link works and is the venue's own site |
| `instagram_found` | `y`, `n`, `?`, `none` | Handle linked from the venue's own site or listing. Add it to `accounts/` if it is a business account |
| `booking_method` | `whatsapp`, `call`, `walk_in`, `partner`, `tickets`, `unknown` | How a group books today |
| `groups_of_6` | `y`, `n`, `?` | Can it seat 6 together? The core use case |
| `price_band` | 1–4 | KSh per head bands as in the app |
| `check_method` | `call`, `visit`, `venue_reply`, `website`, `instagram`, `two_sources` | Strongest check used. A call or the venue's own reply is best |
| `checked_on` | YYYY-MM-DD | Day of the check. Older than 30 days before beta: re-check |
| `checked_by` | `curator`, `founder`, `desk`, `venue_lead`, `ops` | A role, never a name |
| `claim_message` | YYYY-MM-DD | Day "You're on Plansy" went out (`messages/claim-it-free.md`) |
| `claim_status` | `none`, `sent`, `no_reply`, `claimed`, `declined`, `opted_out` | `opted_out`: stop all messages; if they asked for removal, raise a takedown |
| `whatsapp_booking` | `not_asked`, `asked`, `yes`, `no` | Only `yes` after the venue said yes in the claim flow (decision #30) |
| `collections` | Collection IDs, `;`-separated | Proposed members of `collections/collections.toml` |
| `notes` | Short text | Never a person's name, phone or email |

**Never in this file:** phone numbers, email addresses, owners' or staff names, screenshots. Contacts go into the admin console, which keeps them sealed. `opscheck.py validate` refuses phone- and email-shaped text.

## One check, step by step (about 8–12 minutes [A])

1. Open the place in the console (X2, Places). Compare name, pin, category, hours, phone, website.
2. Look at the venue's own website and its own public social page (read only, in the normal app).
3. Call or WhatsApp the listed **business** number from the desk phone. Ask: open today? hours? can you seat 6? how do groups book? Use the script in `messages/claim-it-free.md`, section 6.
4. Fix anything wrong in the console. Every edit is logged.
5. Fill the row. Set `checked_on`.
6. If the venue is happy, send the claim message the same day and set `claim_message` and `claim_status`.

Batch calls: 10:00–12:00 and 15:00–17:00 on weekdays, when venues pick up [A]. The desk calls the top venues first (GD-18, decision #38).

## Track progress

```bash
python3 ops/tools/opscheck.py progress ops/venues/top500-checklist.csv
```

It prints done against the weekly target, by area, by category, claims and WhatsApp opt-ins, and stale checks. It exits 1 when behind, so a scheduled run can flag it.

| By | Done (hand-checked) |
| --- | --- |
| 17 Jan | 25 |
| 24 Jan | 60 |
| 31 Jan | 100 (founder and desk) |
| 7 Feb | 200 |
| 14 Feb | 300 |
| 21 Feb | 400 |
| 28 Feb | 500 |

**Honest load:** 400 checks in February at about 10 minutes each is about 67 hours, roughly 17 a week of the curator's 30–45. That leaves little for the queue, events and offers. If the curve slips in week 1 of February, the founder or venue lead takes the venue calls for the top 100 (the risk is in `ops/README.md`).
