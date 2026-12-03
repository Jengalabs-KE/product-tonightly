# Venue templates for Meta review

Generated from `src/venue/templates.ts` by `src/venue/write-pack.ts`. Do not edit by hand.

The four messages a venue gets about one booking. All English (`en`), all utility. Each says it
comes from an AI assistant and how to STOP. Nothing here is submitted or sent: the founder submits
them in WhatsApp Manager once the Meta account exists (`GO-LIVE.md`).

Submit the 3 new ones from `venue-templates.json` (one body each, `POST /{WHATSAPP_BUSINESS_ACCOUNT_ID}/message_templates`).
`venue_booking_request` is already in `templates.json`; do not submit it twice.

Meta limits kept (a test checks each): body 1024 characters at most; footer 60; button text 25;
variables numbered in order, never first or last in the body, never side by side; at least three
fixed words per variable; an example for every variable; no promotion in a utility template.

| Name | New | Buttons | Variables |
| --- | --- | --- | --- |
| `venue_booking_request` | no, in templates.json | Yes · No · Suggest another time | 5 |
| `venue_booking_reminder` | yes | Still fine · Can't host it · Another time | 5 |
| `venue_booking_change` | yes | Yes · No · Suggest another time | 8 |
| `venue_booking_cancel` | yes | Got it | 5 |

## `venue_booking_request`

- **Category:** utility. A booking request to a venue that opted in to receive them. Says it is from an AI assistant. Already submitted from `templates.json`; listed here so the venue set is in one place.
- **When:** An opted-in venue, after the organiser taps Send request (09:00 to 21:00 only).
- **Consent needed:** `venue_booking_requests` (the venue's opt-in, confirmed by the desk).
- **Variables:** {{1}} party size; {{2}} day; {{3}} time; {{4}} acceptable window; {{5}} guest first name.
- **Buttons:** Yes · No · Suggest another time.

Wording as submitted:

```text
Hello, this is Tilly, Tonightly's booking assistant (AI), writing for a guest. Could you take a table for {{1}} on {{2}} at {{3}}? Times from {{4}} also work. Guest name: {{5}}. Please tap a reply below.
Reply STOP to stop booking requests.
```

Sample (made-up values, also in the submission as the example):

```text
Hello, this is Tilly, Tonightly's booking assistant (AI), writing for a guest. Could you take a table for 6 on Fri 4 Dec at 8pm? Times from 7:30pm to 9pm also work. Guest name: Wanjiru. Please tap a reply below.
Reply STOP to stop booking requests.
```

## `venue_booking_reminder`

- **Category:** utility. A reminder about a booking the venue itself confirmed, asking only whether it still stands. No offer, no promotion.
- **When:** The venue that confirmed, once, the day of the booking (09:00 to 21:00 only), if the booking has not changed.
- **Consent needed:** `venue_booking_requests` (the venue's opt-in, confirmed by the desk).
- **Variables:** {{1}} party size; {{2}} day; {{3}} time; {{4}} guest first name; {{5}} booking code.
- **Buttons:** Still fine · Can't host it · Another time.

Wording as submitted:

```text
Hello, this is Tilly, Tonightly's booking assistant (AI). A reminder of the table for {{1}} on {{2}} at {{3}}, booked for {{4}}. Booking code {{5}}. Is it still fine?
Reply STOP to stop booking requests.
```

Sample (made-up values, also in the submission as the example):

```text
Hello, this is Tilly, Tonightly's booking assistant (AI). A reminder of the table for 6 on Fri 4 Dec at 8pm, booked for Wanjiru. Booking code TNL-48K2. Is it still fine?
Reply STOP to stop booking requests.
```

## `venue_booking_change`

- **Category:** utility. The guest changed the time, day or head count of a booking the venue confirmed; the venue is asked to agree. Goes only after the organiser taps the change sheet.
- **When:** The venue that confirmed, once per change, after the organiser taps the change sheet (09:00 to 21:00 only). A change of one head is never sent.
- **Consent needed:** `venue_booking_requests` (the venue's opt-in, confirmed by the desk).
- **Variables:** {{1}} guest first name; {{2}} booking code; {{3}} new party size; {{4}} day; {{5}} new time; {{6}} current party size; {{7}} current day; {{8}} current time.
- **Buttons:** Yes · No · Suggest another time.

Wording as submitted:

```text
Hello, this is Tilly, Tonightly's booking assistant (AI). {{1}} would like to change booking {{2}} to a table for {{3}} on {{4}} at {{5}}. The booking now stands for {{6}} on {{7}} at {{8}}. Can you take the new one? Please tap a reply below.
Reply STOP to stop booking requests.
```

Sample (made-up values, also in the submission as the example):

```text
Hello, this is Tilly, Tonightly's booking assistant (AI). Wanjiru would like to change booking TNL-48K2 to a table for 8 on Fri 4 Dec at 8:30pm. The booking now stands for 6 on Fri 4 Dec at 8pm. Can you take the new one? Please tap a reply below.
Reply STOP to stop booking requests.
```

## `venue_booking_cancel`

- **Category:** utility. Tells the venue the guest cancelled a booking it confirmed, so it can release the table. Goes only after the organiser taps the cancel sheet. No reply needed.
- **When:** The venue that confirmed, once, after the organiser taps the cancel sheet (09:00 to 21:00 only; outside that the organiser gets the text to send or call).
- **Consent needed:** `venue_booking_requests` (the venue's opt-in, confirmed by the desk).
- **Variables:** {{1}} party size; {{2}} day; {{3}} time; {{4}} guest first name; {{5}} booking code.
- **Buttons:** Got it.

Wording as submitted:

```text
Hello, this is Tilly, Tonightly's booking assistant (AI). The guest has cancelled the table for {{1}} on {{2}} at {{3}}, booked for {{4}}. Booking code {{5}}. You can release it. Thank you.
Reply STOP to stop booking requests.
```

Sample (made-up values, also in the submission as the example):

```text
Hello, this is Tilly, Tonightly's booking assistant (AI). The guest has cancelled the table for 6 on Fri 4 Dec at 8pm, booked for Wanjiru. Booking code TNL-48K2. You can release it. Thank you.
Reply STOP to stop booking requests.
```
