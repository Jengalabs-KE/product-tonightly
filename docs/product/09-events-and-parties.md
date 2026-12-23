# 09. Events and parties

Plansy covers two very different things: **public events** anyone can go to, and **private parties** that only invited people should see. They share the plan and RSVP tools but never mix in discovery.

## Public events

### What counts
Concerts, club nights, DJ sets, live music, comedy, theatre, sports screenings, brunch parties, food festivals, markets, art openings, business events (conferences, expos, networking, meetups), and hotel events (brunches, pool parties). Categories follow the taxonomy in `03`, section P.

### Where they come from
All sources, schedules and checks are in `16-discovery-and-freshness-agents.md`. In short:

| Source | Notes |
| --- | --- |
| Discovery agents | Ticketing pages, venue sites, structured event markup, curated Instagram and Facebook public pages read logged out through a vendor (founder's risk), Luma iCal, newsletters, press. |
| Promoter and venue submissions (J2) | A "Submit an event" form on web and in the app: upload a poster or paste a link; AI fills the fields; the promoter checks and submits; human approval for new promoters. |
| Forwarded posters | Anyone can forward a poster to the Plansy WhatsApp number or upload it in the app (O16). |
| Partnerships | Feeds or tracked links with Quicket, Mookh, Ticketsasa, Hustlesasa, EatOut (Nairobi Restaurant Week), the tourism board, festival organisers. Pursued from month one. |
| Recurring events table | Annual events shown as "expected" early (O18). |

### Promoter accounts (J3, V1)
- Claim a promoter profile (verified by a code to the business number or a link from their official Instagram bio).
- Post and edit events, see views, saves, plans and click-outs, answer questions.
- Followers get alerts for new events (`18`).
- Free at first; promoted placement later, always labelled.

### Event page
Title, poster (only if the promoter supplied it; otherwise a link to the source), date and time, venue with map, price tiers, age limit, dress code, performers, "Found on [source], checked 2h ago", friends going or interested, **Get tickets** (link out, affiliate where available), **Plan this with friends**, Save, Share, "Report wrong or remove".

### Status
Scheduled, sold out, cancelled, postponed, moved, all detected and labelled as in `16`. People who saved or planned the event are told of changes.

### Tickets
| Phase | How |
| --- | --- |
| MVP | **Link out** to the original ticket page. Affiliate or referral tags where a programme exists, disclosed. Deep links carry a tag so every partner deal can be measured. |
| V1 | **Group tickets** (J7): the plan shows how many tickets the group needs; each member taps through to buy their own, or one person buys for all and others pay back by M-Pesa (bill split, E6). Partner checkout embedded where a ticketer agrees. |
| V2 | **Own ticketing** (J8) for small events and private parties that want paid entry, only after legal, tax and payments checks and agreements with partners. |

## Events inside a group plan
An event can be a suggestion in a group plan like any place. The scoring in `04` uses ticket price as the price, ticket availability as bookability, and travel to the venue. Multi-stop nights (D23, V1) can join "dinner, then the club night".

## Private parties

The Partiful-style flow, adapted for WhatsApp and M-Pesa.

### Create (J4)
1. Tap **Host a party**. Pick a type (birthday, house party, dinner party, baby shower, graduation, braai or nyama choma, office party).
2. Name, date and time, cover image (from a set, or upload).
3. Location: a venue in Plansy (and the concierge can book it) or a private address. **Private addresses are hidden until a guest's RSVP is accepted.**
4. Visibility: **Invite only** (default), **Friends of guests** (V1), or **Public** (becomes a public event and goes through the checks in `16`).
5. Options: plus-ones allowed or not, guest approval on or off, max guests, RSVP deadline, questions for guests (dietary needs, song requests, T-shirt size).
6. Share the invite link to WhatsApp.

### RSVP without the app
- Guests open the link in the browser, enter a first name and phone number (one-time code), and answer **Going**, **Maybe** or **Can't go**, plus any questions.
- Hosts see the guest list, answers and diets in one place, and can message all guests (push for app users, WhatsApp utility messages for web guests who opted in).
- Reminders: day before and 3 hours before, with directions.

### Hosts and co-hosts (J5, V1)
- Co-hosts can edit, approve guests and message guests.
- **Hidden guest of honour** for surprises: the guest of honour cannot see the party, and the app warns if someone tries to invite them.
- Waitlist when the party is full.

### Chip-in (J6, V1)
- The host sets a chip-in: an amount per guest or a target ("KES 15,000 for cake and deposit"), what it is for, and a deadline.
- Guests pay with M-Pesa STK Push or card, each with their own tap and PIN.
- Money goes **directly to the host's own M-Pesa or to the venue's till through a licensed payment partner**; Plansy does not hold the money (see payment rules in `12`).
- Hosts see who has paid; reminders go to those who have not (max 2).
- Refund rules are set by the host and shown before paying.

### Party add-ons (Later)
Cake, drinks delivery, decor and DJ partners, offered to hosts with clear labels.

### Privacy and safety for parties
- Private parties never appear in feeds, search, the finder or the warehouse demand data.
- Guest lists are personal data; only hosts and co-hosts see the full list; guests see who else is going only if the host allows it.
- 18+ parties (J10): the invite says "18+, bring ID". Guests are not asked their age; the host is responsible at the door. Someone who told us they are under 18 cannot join.
- Report a party (spam, safety concern).
- After the party, the guest list is deleted after 90 days unless the host saves it as a crew.

## Metrics
Events live tonight; click-outs to tickets per active user; plans that include an event; ticket conversions reported by partners; parties created; RSVP rate; chip-in completion; share of parties created by first-time users (a growth loop: every guest sees Plansy).
