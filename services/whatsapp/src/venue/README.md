# Venue side of WhatsApp (plan 13, B56 / G7)

What a venue gets from us and how we read what it says back. Code only: **nothing here sends a
message**, and no Meta account, number or template exists. The venue code is given no sender and no
Graph transport (see `VenueReplyContext`); it hands back the message to send.

| File | What it does |
| --- | --- |
| `templates.ts` | The four venue templates (request, reminder, change, cancel), Meta's rules as a check, a renderer, the Graph body (built, not sent) |
| `payload.ts` | Button ids: `v1:bk:…` (request, B22) and `v1:vb:<booking>:<rem\|chg\|cnl>:<answer>` (new templates) |
| `reader.ts` | Reads a reply: buttons first, then typed English and Swahili by rules, into one answer with a confidence |
| `apply.ts` | Turns a reading into a booking update (pure): updated booking, events for Tilly, desk item, message to send, notice owed to the group |
| `handler.ts` | One inbound message: who sent it, which booking, read, apply, save. Wrong sender: ignored and logged |
| `desk.ts` | The desk queue: replies a person must read |
| `pack.ts`, `write-pack.ts` | Write `meta/venue-templates.json` and `meta/VENUE-TEMPLATES.md` |

## The rules in code

- A tap is exact. Only a tap on **Yes**, on the message that asked for the time now on offer, confirms.
- **Typed text never confirms**, even a clear "ndio": the booking is restated with Yes / No / Another
  time buttons once. A second typed reply goes to the desk. (B22's rule, stricter than plan 03 8.5.)
- A reply that cannot be read with confidence (another day, a condition, a different size, a photo,
  words we do not know) goes to the **desk** and never confirms.
- Another time is a counter-offer for the **organiser's tap**; it is never accepted here.
- A deposit, pre-order or payment ask goes to the desk as urgent; the agent never agrees to money.
- After a venue's yes, a typed reply never changes the booking: "sorry full" to a reminder is an
  urgent desk item; the organiser is told only once a person or a tap confirms it, "can do 9pm" is a request for another time.
- A reply from a number that is not the venue's (or a tap for another venue's booking) is ignored and
  logged with a hash of the number, never the number.

## Wiring it in (the integrator)

See "What is left" in `.handover/plwa-venue.md`. In short: add the three new template names to
`templates/catalogue.ts`; call `handleVenueReply` for the venue line before `handleVenueMessage`
and send what it returns; give the host a `DeskQueue`.
