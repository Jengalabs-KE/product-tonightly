# Curator handbook

For the Plansy curator (part-time, from 1 Feb 2027) and anyone covering the desk. It says what to do each day, how to use the admin console, what to check, and how to handle takedowns.

**The job in one line:** keep everything a group sees in Nairobi true, fresh and credited, so the hub looks alive on 1 March and stays that way.

**Your targets before the beta (28 Feb):** 500 venues hand-checked; 12 collections live; the 2027 recurring events entered; 20 venues opted in to WhatsApp booking (with the founder and the venue lead).

---

## 1. Ground rules (read first)

1. **Facts and links, never copies.** Store what, where, when, price and the link. Write your own one-line summary. Never paste a caption, review or description. Never re-host a poster or photo unless its owner sent it to us.
2. **Credit every source.** Every item keeps its source link. The app shows "From <source> · checked 2h ago".
3. **No tools on other people's sites.** Read Instagram, Facebook and TikTok only in their normal apps, on the Plansy account. No extensions, scripts, savers, scrapers, second accounts or paid "data" services. Never log in anywhere for data except our own accounts.
4. **No personal data.** Business contacts only. No owners' or promoters' personal numbers, no names of private people, no screenshots of chats. Nothing personal goes into git or a spreadsheet. Contacts live in the console, which seals them.
5. **Private stays private.** Never list a private party, a house party or a child's event. Never list an event whose payment goes to a personal M-Pesa number (scam sign).
6. **Takedowns within 24 hours.** Always. See section 5.
7. **Money and bookings: say nothing you have not checked.** Prices carry "as of" dates. Never promise a table.
8. **Ask when unsure.** "Message organiser" in the queue, or ask the founder. A held item costs less than a wrong one.

---

## 2. Your day (East Africa Time)

| Time | What | Where | About |
| --- | --- | --- | --- |
| 09:00 | **Takedowns first.** Clear anything with a running 24-hour clock | Console, Takedowns (X6) | 5–10 min |
| 09:15 | **Urgent queue.** Events in the next 48 hours (they sort to the top) | Queue (X1) | 30–45 min |
| 10:00 | **Venue checks and calls** (top-500 checklist), 10–12 venues | Places (X2), desk phone | 2 h |
| 12:00 | Lunch | | |
| 13:00 | **Rest of the queue** to empty, or to under 20 items | Queue (X1) | 45–60 min |
| 14:00 | **Watch list and posters.** New posts from the account list; posters forwarded to the desk | Instagram app (Plansy account), desk WhatsApp, console | 30–45 min |
| 15:00 | **Venue calls, second batch**, plus claim messages to venues checked today | Desk phone | 1–1.5 h |
| 16:30 | **Today's work in the files:** checklist rows, progress check | `ops/` | 15 min |
| 16:45 | **Claims and replies** from venues; WhatsApp booking opt-ins | Claims (X4), desk WhatsApp | 15 min |

On a 30-hour week, do the takedowns, urgent queue and watch list every working day, and spread the rest.

### Week rhythm

| Day | Extra |
| --- | --- |
| Monday | `opscheck.py due` (recurring events to look for); `opscheck.py offers` (hotel offers); business events for the week; progress against the target |
| Tuesday | Hotel offers: re-check live offers on hotels' own pages; outreach to 3 new hotels |
| Wednesday | Promoters: "send us your weekend line-up by Thursday" to the regulars (desk WhatsApp, people who saved our number) |
| Thursday | Weekend pre-warm: re-check every weekend event once. Watch list twice |
| Friday | Same as Thursday. Live-music collection refresh. Desk covers the evening if the rota says so |
| Saturday | Desk rota only (beta: Thursday to Saturday evenings). Watch list once |
| Every 2 weeks | Collections: re-check members past `recheck_days`; drop closed or opted-out venues |

---

## 3. The admin console

Open on the laptop only. It is never on the public web. Sign in with your work email: a one-time link or code, then your **second factor** (an authenticator app). If the console refuses you, tell the founder. Never share a session.

Your role is **curator**. You can work the queue, places, events and the recurring table, claims and takedowns. Moderators handle Takes, and ops handles sources and money switches. Ask them for those.

### Today

The front page. Shows the queue size, urgent items, takedowns on the clock and the daily spot checks. Start here.

### Queue (X1): the main job

Items come from discovery, the poster reader, Tilly's searches, user reports and submissions. Each opens with the **source on the left** and our **fields on the right**, with the words each field was read from highlighted.

**Order:** events in the next 48 hours first (soonest first), then by due time, then oldest.

**Keys:**

| Key | Does |
| --- | --- |
| `a` | Approve and publish |
| `e` | Edit fields (only the editable ones), then `Ctrl`/`Cmd` + `Enter` to save |
| `m` | Merge with an existing listing (a duplicate) |
| `r` | Reject, then a reason: `1`–`8` pick the preset |
| `h` | Hold (needs more information; "Message organiser" when unsure) |
| `t` | Take the item (so nobody else works it) |
| `j` / `k` | Next / previous |
| `Esc` | Leave edit or reject |

**Reject presets:** 1 duplicate; 2 not a real event or place; 3 wrong or unclear date; 4 looks like a scam (payment to a personal number); 5 private party; 6 not suitable (children or explicit content); 7 the organiser or venue opted out; 8 past event.

**Always a person, never auto-published:** "opening soon" items, closures, pop-ups and chef moves. Closures need **two independent signals** plus your check, ideally a call.

**Spot checks:** a share of auto-published items (5%) comes back to you each day. Treat them like new items. If a source keeps failing, tell ops: they can put it on "human only" (the source breaker).

### Places (X2)

Every field shows where it came from and when. Use it for the top-500 checks: fix hours, phone, booking method, price band, status. Merge and split duplicates here. "Hide" takes a place off the app at once (use it for takedowns and confirmed closures).

### Events (X3) and the recurring table

Edit event status (sold out, cancelled, postponed, moved), link an event to its series. **Events > Recurring** holds the yearly series: add each from `ops/events/recurring-2027.csv` (`opscheck.py series` prints the fields) and keep the "next window" right so discovery looks in time.

### Claims (X4)

Venues claiming their page. Check the claim came from the venue's listed business number, its own website or Instagram bio, or documents. Approve, then confirm the WhatsApp booking opt-in only if the venue said yes.

### Takedowns (X6)

Each request shows a 24-hour countdown. See section 5.

### Other screens you may look at

Data quality by area (X9): where listings are thin or stale; use it to choose which venues to call. Sources (X11): risk tier, reliability and opt-outs (ops changes switches). Activity: everything you did, logged.

---

## 4. What to check

### An event

| Check | Pass if |
| --- | --- |
| Real and public | Organiser or venue is a real business; the event is open to the public |
| Date and time | Match the organiser's or venue's own page or poster. "This Saturday" is resolved against the post date |
| Venue | Matched to the right place (not a namesake in another area). New venue → add it as a candidate |
| Ticket link | Works, and belongs to the organiser, the venue or a known ticketing site |
| Price | Matches the source; "free entry" only if stated |
| Age | 18+ flag where the venue or poster says so; the venue's limit wins (decision #7) |
| Safety | No payment to a personal number; no children's private event; no explicit content |
| Duplicates | Same venue, start within 3 hours and a similar title, or the same ticket link → merge |
| Series | Yearly or weekly? Link to its series |

### A place (top-500 check)

Exists at the pin; trading (open, temporarily closed, permanently closed, opening soon); hours this week; business phone or WhatsApp works and is the venue's own; website is the venue's own; Instagram handle linked from its own site; how groups book; seats 6 (and 8+); price band. Step-by-step and columns: `ops/venues/README.md`.

### A hotel offer

Price, what's included, days, start and end date, booking link, all on the hotel's own page or confirmed by its reservations desk. No end date → hidden. See `ops/partners/README.md`.

### "New" and "closed"

- **New:** opened in the last 60 days, two independent signals (for example the venue's own post plus a press piece or our call), and your check.
- **Opening soon:** only with a date from the venue or operator; re-check 48 hours before.
- **Closed for good:** two signals (a "closed" post, a dead phone plus no activity for 60 days, a call) and your check. The page stays and says "Closed". Naming a venue closed by mistake hurts a real business: when in doubt, hold.

---

## 5. Takedowns: within 24 hours, every time

A takedown is any request to remove or correct something we show: from a venue, an organiser, a photographer, a reviewer, a platform or a lawyer. It can come through the "Remove or correct this" button, email, the site form, WhatsApp or the venue page. **The clock starts when it reaches us, not when you see it.**

1. **Log it** in Takedowns (X6) if it did not arrive there itself (email, WhatsApp, phone). The 24-hour clock starts from when it was received.
2. **Hide first** if there is any doubt. Hiding is instant and reversible. Decide afterwards.
3. **Decide the scope:** one item; everything from that source; the whole venue; everything from a domain.
4. **Act:** remove, or correct, or (only with a clear reason recorded) reject. Removal also puts the venue, handle, domain or URL on the **opt-out list**, so discovery never brings it back.
5. **Reply** (template: `ops/messages/claim-it-free.md`, section 9). Until the API sends replies, the founder sends them from the team inbox; mark "reply sent".
6. **Escalate to the founder at once** (and still hide within 24 hours): anything from a lawyer, a court, the Data Protection Commissioner, Google, Meta, a ticketing company or any platform; any request about a person's personal data; anything you are unsure of.

Never argue, never ask why, never make removal depend on claiming the page.

---

## 6. Data files in `ops/` (your tools)

Run from the repository folder on the laptop. Python 3.11 or later; nothing to install.

```bash
python3 ops/tools/opscheck.py validate                                         # all files well-formed, no personal data
python3 ops/tools/opscheck.py progress ops/venues/top500-checklist.csv          # where the 500 stand
python3 ops/tools/opscheck.py collections ops/venues/top500-checklist.csv       # are the 12 collections full?
python3 ops/tools/opscheck.py due ops/events/recurring-2027.csv --weeks 6       # events to look for
python3 ops/tools/opscheck.py offers ops/partners/hotel-offers.csv              # offers to expire or re-check
```

| File | You update it when |
| --- | --- |
| `venues/top500-checklist.csv` | After each venue check (status, checks, claim) |
| `collections/collections.toml` | Never without the founder's yes (the 12 definitions) |
| `events/recurring-2027.csv` | A date is announced, or a series stops |
| `sources/*.csv` | A source is added, paused or opted out |
| `accounts/instagram-business-accounts.csv` | A business account is added or asks to stop |
| `partners/*.csv` | Hotel outreach and offers |

Commit the files at the end of each day on your branch (the founder or an agent can do it for you). `validate` must pass first.

---

## 7. Who to ask

| About | Ask |
| --- | --- |
| Legal letters, platform complaints, personal-data requests, anything public | Founder |
| Venue deals, WhatsApp booking opt-ins, hotel partners | Venue lead (founder until hired) |
| Takes, comments, user reports about people | Moderator |
| Source switches, costs, breakers, console errors | Ops (founder until hired) |

## 8. Weekly note (Friday, 5 lines, to the founder)

1. Venues checked this week and in total (from `progress`), and whether on target.
2. Collections ready (from `collections`).
3. Claims sent and claimed; WhatsApp booking opt-ins.
4. Takedowns received and all closed within 24 hours (yes or no).
5. One thing that would make next week faster.
