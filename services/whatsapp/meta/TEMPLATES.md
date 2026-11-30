# WhatsApp template pack for Meta review

Generated from `src/templates/catalogue.ts` by `pnpm templates:pack`. Do not edit by hand.

13 templates, all English (`en`): 11 utility, 2 marketing.
Submit them in WhatsApp Manager > Message templates, or send each body in `templates.json` to
`POST /{WHATSAPP_BUSINESS_ACCOUNT_ID}/message_templates`. Then mark each one approved in the admin
tools (`PUT /staff/whatsapp/templates/:name`), so the sender lets it out. Nothing is sent from a
template that is not marked approved.

| Name | Category | Goes to | Buttons |
| --- | --- | --- | --- |
| `plan_invite` | utility | member | I'm in · Can't make it |
| `vote_reminder` | utility | member | Vote now · Can't make it |
| `its_on` | utility | member | Can't make it |
| `venue_booking_request` | utility | venue | Yes · No · Suggest another time |
| `venue_booking_followup` | utility | venue | Yes · No · Suggest another time |
| `venue_booking_closed` | utility | venue | none |
| `booking_confirmed` | utility | member | Can't make it |
| `booking_declined` | utility | member | none |
| `booking_counter_offer` | utility | member | Take it · Find another |
| `plan_reminder` | utility | member | Running late · Can't make it |
| `square_up_request` | utility | member | none |
| `take_prompt` | marketing | member | none |
| `weekend_ideas` | marketing | member | none |

## `plan_invite`

- **Category:** utility. goes only to an app member who turned on WhatsApp updates and is already in this plan (joined, or added by a crew friend and accepted in the app). It is about that one plan. First invites to people not on Tonightly go from the organiser's own WhatsApp, not this template.
- **When:** A plan member with WhatsApp updates on, once, so they can vote from WhatsApp.
- **Consent needed:** `wa_plan_updates`.
- **Variables:** {{1}} organiser first name; {{2}} occasion; {{3}} day and time window; {{4}} plan link.
- **Buttons:** I'm in · Can't make it.

Wording as submitted:

```text
Hi! {{1}} started a plan: {{2}}, {{3}}. Are you in? Vote with the crew here: {{4}} or tap below.
Reply STOP to stop plan messages.
```

Sample (made-up values, also in the submission as the example):

```text
Hi! Wanjiru started a plan: Dinner, Fri 4 Dec, 7:30–10pm. Are you in? Vote with the crew here: https://tonightly.example/p/K7Q2XD or tap below.
Reply STOP to stop plan messages.
```

## `vote_reminder`

- **Category:** utility. an update on a plan the person joined (votes close soon). Only to members who have not voted.
- **When:** Members who have not voted, before the vote closes (at most once an hour).
- **Consent needed:** `wa_plan_updates`.
- **Variables:** {{1}} votes so far; {{2}} people in; {{3}} occasion; {{4}} deadline time.
- **Buttons:** Vote now · Can't make it.

Wording as submitted:

```text
So far {{1}} of {{2}} have voted on the {{3}} plan. Polls close at {{4}}, so add your vote now.
```

Sample (made-up values, also in the submission as the example):

```text
So far 3 of 5 have voted on the Dinner plan. Polls close at 6pm, so add your vote now.
```

## `its_on`

- **Category:** utility. the result of a plan the person voted in.
- **When:** Everyone still in, when the plan locks.
- **Consent needed:** `wa_plan_updates`.
- **Variables:** {{1}} place name; {{2}} day; {{3}} time.
- **Buttons:** Can't make it.

Wording as submitted:

```text
It's on: {{1}} won the vote. See you {{2}} at {{3}}. Updates for this plan will come here.
```

Sample (made-up values, also in the submission as the example):

```text
It's on: Saffron Yard won the vote. See you Fri 4 Dec at 8pm. Updates for this plan will come here.
```

## `venue_booking_request`

- **Category:** utility. a booking request to a venue that opted in to receive them (venue page or recorded call). Says it is from an AI assistant.
- **When:** An opted-in venue, after the organiser taps Send request (09:00 to 21:00 only).
- **Consent needed:** `venue_booking_requests`.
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

## `venue_booking_followup`

- **Category:** utility. one follow-up on the same request after 20 or 30 minutes with no answer.
- **When:** The same venue, once, if it has not answered.
- **Consent needed:** `venue_booking_requests`.
- **Variables:** {{1}} party size; {{2}} day; {{3}} time; {{4}} guest first name.
- **Buttons:** Yes · No · Suggest another time.

Wording as submitted:

```text
Hello again, this is Tilly, Tonightly's booking assistant (AI). Just checking on the table for {{1}} on {{2}} at {{3}} for {{4}}. Can you take it?
Reply STOP to stop booking requests.
```

Sample (made-up values, also in the submission as the example):

```text
Hello again, this is Tilly, Tonightly's booking assistant (AI). Just checking on the table for 6 on Fri 4 Dec at 8pm for Wanjiru. Can you take it?
Reply STOP to stop booking requests.
```

## `venue_booking_closed`

- **Category:** utility. tells a venue that never answered that the request is closed, so it does not hold a table.
- **When:** The same venue, once, when we stop waiting (45 minutes, no answer).
- **Consent needed:** `venue_booking_requests`.
- **Variables:** {{1}} party size; {{2}} day; {{3}} time.
- **Buttons:** none.

Wording as submitted:

```text
Hello, this is Tilly, Tonightly's booking assistant (AI). The guest no longer needs the table for {{1}} on {{2}} at {{3}}. Thank you, no reply is needed.
Reply STOP to stop booking requests.
```

Sample (made-up values, also in the submission as the example):

```text
Hello, this is Tilly, Tonightly's booking assistant (AI). The guest no longer needs the table for 6 on Fri 4 Dec at 8pm. Thank you, no reply is needed.
Reply STOP to stop booking requests.
```

## `booking_confirmed`

- **Category:** utility. confirmation of a booking the group asked for.
- **When:** Everyone still in, when the venue taps Yes.
- **Consent needed:** `wa_plan_updates`.
- **Variables:** {{1}} place name; {{2}} day; {{3}} time; {{4}} party size; {{5}} booking code.
- **Buttons:** Can't make it.

Wording as submitted:

```text
You're booked
Your table at {{1}} is set: {{2}} at {{3}}, table for {{4}}. Booking code {{5}}. Tilly will remind you before you go.
```

Sample (made-up values, also in the submission as the example):

```text
You're booked
Your table at Saffron Yard is set: Fri 4 Dec at 8pm, table for 6. Booking code TNL-48K2. Tilly will remind you before you go.
```

## `booking_declined`

- **Category:** utility. the venue said no to the group's booking; no charge.
- **When:** Everyone still in, when the venue says no.
- **Consent needed:** `wa_plan_updates`.
- **Variables:** {{1}} place name; {{2}} day; {{3}} plan link.
- **Buttons:** none.

Wording as submitted:

```text
Sorry, {{1}} couldn't take the table on {{2}}. You haven't been charged. Tilly has new options in your plan: {{3}} and will book once you pick.
```

Sample (made-up values, also in the submission as the example):

```text
Sorry, Saffron Yard couldn't take the table on Fri 4 Dec. You haven't been charged. Tilly has new options in your plan: https://tonightly.example/p/K7Q2XD and will book once you pick.
```

## `booking_counter_offer`

- **Category:** utility. the venue offered another time for the booking; the organiser decides.
- **When:** The organiser only, when the venue offers another time.
- **Consent needed:** `wa_plan_updates`.
- **Variables:** {{1}} place name; {{2}} requested time; {{3}} offered time; {{4}} day.
- **Buttons:** Take it · Find another.

Wording as submitted:

```text
Update from Tilly: {{1}} is full at {{2}} but can do {{3}} on {{4}}. Should Tilly take that time?
```

Sample (made-up values, also in the submission as the example):

```text
Update from Tilly: Saffron Yard is full at 8pm but can do 9:30pm on Fri 4 Dec. Should Tilly take that time?
```

## `plan_reminder`

- **Category:** utility. reminder on the day of a plan the person is going to, with directions.
- **When:** Everyone still in, on the day, before the plan.
- **Consent needed:** `wa_plan_updates`.
- **Variables:** {{1}} place name; {{2}} time; {{3}} day; {{4}} directions link.
- **Buttons:** Running late · Can't make it.

Wording as submitted:

```text
Reminder: {{1}} at {{2}}, {{3}}. Directions: {{4}} See you there.
```

Sample (made-up values, also in the submission as the example):

```text
Reminder: Saffron Yard at 8pm, Fri 4 Dec. Directions: https://tonightly.example/d/abc See you there.
```

## `square_up_request`

- **Category:** utility. the person's share of a bill from a plan they went on. No payment link to us; they pay a friend from their own M-Pesa.
- **When:** One member, after the night, when the organiser asks for shares.
- **Consent needed:** `wa_plan_updates`.
- **Variables:** {{1}} plan name; {{2}} amount with currency; {{3}} payee first name; {{4}} split link.
- **Buttons:** none.

Wording as submitted:

```text
Time to square up for {{1}}. Your share is {{2}}, paid to {{3}}. See the split: {{4}} Pay from your own M-Pesa when ready. Tonightly never asks for your PIN.
```

Sample (made-up values, also in the submission as the example):

```text
Time to square up for Friday dinner. Your share is KSh 1,850, paid to Brian. See the split: https://tonightly.example/s/abc Pay from your own M-Pesa when ready. Tonightly never asks for your PIN.
```

## `take_prompt`

- **Category:** marketing. asks for a review. Goes only to people who said yes to marketing messages. Not used in the closed beta.
- **When:** One member with marketing consent, the day after.
- **Consent needed:** `wa_marketing`.
- **Variables:** {{1}} place name; {{2}} take link.
- **Buttons:** none.

Wording as submitted:

```text
How was {{1}} last night? Write a quick take and help your crew pick next time: {{2}} Thanks for going out with Tonightly.
Reply STOP to opt out.
```

Sample (made-up values, also in the submission as the example):

```text
How was Saffron Yard last night? Write a quick take and help your crew pick next time: https://tonightly.example/t/abc Thanks for going out with Tonightly.
Reply STOP to opt out.
```

## `weekend_ideas`

- **Category:** marketing. weekend ideas the person did not ask for on that day. Goes only to people who said yes to marketing messages and to ideas on WhatsApp. Sent from the same number as bookings, so a block or low quality rating would hit bookings too (risk accepted by the founder; a separate number or category if Meta allows).
- **When:** One member with marketing consent and ideas on WhatsApp, Thursday 16:00, at most once a week, inside the 1-a-day and 5-a-week limit for ideas.
- **Consent needed:** `wa_marketing`.
- **Variables:** {{1}} crew name; {{2}} idea names; {{3}} ideas link.
- **Buttons:** none.

Wording as submitted:

```text
Ideas for Saturday with {{1}}: {{2}}. Start a plan with your crew here: {{3}} Have a good weekend.
Reply STOP to opt out.
```

Sample (made-up values, also in the submission as the example):

```text
Ideas for Saturday with Friday Crew: Hornbill Taproom, Salsa night, Saffron Yard. Start a plan with your crew here: https://tonightly.example/app/crew/abc/new-plan Have a good weekend.
Reply STOP to opt out.
```
