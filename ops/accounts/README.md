# Instagram business-account list

**What it is for:** the named accounts we follow for new events, openings and offers. Today the curator reads them by hand in the normal Instagram app, on the real Plansy account (integration workarounds I3). Once Meta approves the app, the same list becomes the Instagram Business Discovery list: the discovery job asks for each account's newest posts (plan/10 section 4, B38 note in section 12). Target: 100 accounts by 14 Dec, 200 by 25 Jan, up to about 1,000 later.

**Business handles only.** Business Discovery cannot see personal or age-gated accounts, and repo rule 2 keeps private people out of git. A DJ or promoter who posts from a personal account is **not** added. Ask them to forward posters to the desk instead, or to switch to a creator or business account.

## Columns (`instagram-business-accounts.csv`)

| Column | Values | Rule |
| --- | --- | --- |
| `handle` | `@name` | Exactly as on Instagram |
| `business_name` | Text | The venue, promoter company, hotel or organiser. Never a person's name |
| `kind` | `venue`, `promoter`, `organiser`, `hotel`, `mall`, `ticketing`, `media`, `brand` | |
| `place_id` | UUID or empty | Our place ID when the account belongs to a venue |
| `area` | Launch-area slug or empty | |
| `handle_source_url` | https link | **Where we learned the handle**: the venue's own website, its claimed page, a ticketing page naming the organiser. Never a guess |
| `account_type` | `business`, `creator`, `unknown` | As the profile shows. A personal account is **never written here**, not even as `removed`: this repository is public, so a personal handle in it would be personal data in git. If an account turns out to be personal, delete its row and put the handle on the console's opt-out list (X6/X11), which is private and stops anyone re-adding it |
| `reachable` | `yes`, `no`, `unknown` | Can Business Discovery read it? Age-gated → `no`; confirm others in the first API week |
| `priority` | `1`, `2`, `3` | 1: top venues and big promoters (read most often). 3: occasional |
| `check_days` | e.g. `thu;fri;sat` | Days to read it by hand while there is no API |
| `added_on` | YYYY-MM-DD | |
| `status` | `active`, `paused`, `opted_out`, `removed` | `opted_out`: the business asked us to stop. Also add the handle to the console's opt-out list (X6/X11) |
| `notes` | Short text | No personal data |

`opscheck.py validate` refuses any `personal` row, handles that are not `@name`, rows with no source link, and anything that looks like a phone number or email.

## Example (made up)

```csv
handle,business_name,kind,place_id,area,handle_source_url,account_type,reachable,priority,check_days,added_on,status,notes
@example.garden.bar,Example Garden Bar,venue,,westlands,https://example.org/contact,business,unknown,1,thu;fri;sat,2027-01-10,active,linked from the venue's own site
```

## How the curator reads the list today (no API yet)

- Use the normal Instagram app on the Plansy professional account. **No tools**: no browser extensions, scripts, savers, scrapers or "Instagram API" services; no second accounts; no copying captions or images.
- For each new post about an event, opening or offer: open the console, add the item with the post link as its source, and write our own one-line summary. Facts only: what, where, when, price, ticket link.
- Thursday to Saturday: priority 1 accounts every day. Other days: every second day.
- Time budget: 30–45 minutes a day Thursday to Saturday [A].

## Hashtags

`ops/sources/hashtags.csv` lists 30 hashtags. The official hashtag search allows about 30 unique hashtags in a rolling 7 days [U], and it waits for Meta's approval. Hashtag hits are **leads**: a person finds the business behind a post and adds the business handle here, never the poster's personal account.
