# Partner hotel offers

**What it is for:** 20–30 Nairobi hotels supply brunches, pool day passes, staycations and spa offers for the beta (doc 16 S14, plan/10 section 8). Groups get a set price and a booking link. Hotels get group bookings. **No fees either way** (decision #37). Affiliate links for stays (Booking.com via CJ) are separate and never change what we show or the order.

## Files

| File | What it is |
| --- | --- |
| `hotels.csv` | Target hotels and where their offers live. Ten to start, from the research of 29 Nov 2026; grow to 20–30 |
| `hotel-offers.csv` | One row per offer. The `day-pass` and `sunday-brunch` collections draw from it |

## Offer record (`hotel-offers.csv`)

| Column | Rule |
| --- | --- |
| `id` | `of-NNN` |
| `hotel_id` | `ht-NN` from `hotels.csv` |
| `offer_type` | `brunch`, `day_pass`, `staycation`, `spa`, `dinner`, `rooftop`, `pool`, `event` |
| `title` | Our own short title. Never the hotel's marketing copy |
| `days` | e.g. `sun` or `sat;sun` |
| `price_kes`, `price_basis` | Number only; `per_person`, `per_room_night`, `per_couple`, `per_group`. Shown with "as of <checked_on>" |
| `includes` | Short, our words: "pool, buffet lunch, 1 soft drink" |
| `valid_from`, `valid_to` | **An offer with no end date, or a past one, is hidden** (research: Easter offers were still live in November) |
| `booking_url` | The hotel's own booking page or a partner link. No link, no listing |
| `source_url` | Where we read it (the hotel's offers page, or "sent by the hotel" with the email kept in the team inbox, not here) |
| `seen_on`, `checked_on` | Re-check weekly and on the end date |
| `status` | `draft` (not yet checked), `live`, `expired`, `hidden` |

Check the file every Monday:

```bash
python3 ops/tools/opscheck.py offers ops/partners/hotel-offers.csv
```

It lists live offers that ended, have no end date, were not checked this week, or have no booking link. Fix them in the console and here.

**Photos:** none, unless the hotel sends them and says we may use them (plan/10 option H stays off).

## Message to a hotel (email from the team inbox; or WhatsApp to the hotel's listed business number from the desk)

> **Subject:** Group brunches and day passes on Plansy
>
> Hello <hotel name> team,
>
> Plansy is a new Nairobi app that helps groups of friends decide where to go and book it together. We open a beta for 300 people on 1 March.
>
> We'd like to list your <brunch / day pass / weekend offer> so groups can find it, agree on it and book it. It's free for you. We send people to your own booking page or your reservations number.
>
> What we need, once a month or whenever it changes:
> - the offer, the price per person and what's included;
> - the days and the start and end dates;
> - the link or number groups should use to book;
> - a photo you're happy for us to use (optional).
>
> We'll show it with "From <hotel name>" and the date we last checked it. If anything is wrong, reply and we'll fix it within 24 hours.
>
> Could you reply with your current offers, or the name of the person who handles them?
>
> Thanks,
> The Plansy team

**Follow-up after 7 days, once:** "Just checking you saw this. Happy to list your Sunday brunch for free from March. A link to your offers page is enough to start."

**When a hotel says yes:** set `outreach_status` to `partner`, add its offers as `draft`, check each one on the hotel's own page or with its reservations desk, then set them `live`.

**When a hotel says no or asks us to stop:** set `declined`, stop all messages, and hide its offers. If it asks for removal, raise a takedown (24 hours).
