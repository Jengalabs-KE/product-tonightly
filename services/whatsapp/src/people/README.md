# Free Tilly in a 1:1 WhatsApp chat (WG2, plan/13 V8)

One message starts a plan. Friends send JOIN. Tilly asks, they tap, the cutoff picks, "It's on" goes out,
Book hands the plan to booking, a reminder follows. Every message is fixed copy from a rule: no model is
called and no key is needed (founder's zero-spend rule, 2 Dec). It runs on the simulator; nothing here sends
to Meta except through the gateway's sender, which is the fake transport on a simulator.

Sources: decision 36 and `docs/product/audits/2026-11-30-group-flow-and-whatsapp-group-mode.md` (3.3, "Free
mode"), `plan/12` (Simple mode, K1 to K3), `plan/13` (V8, WG2), `docs/legal/07-consent-wording.md` (C-WAC v1,
a draft for the advocate: not live) and DPIA 7.

## What a plan looks like

```
Organiser ── "start our planning session for dinner Friday at 8, take everyone's suggestions"
Tilly     ── the notice (C-WAC v1, word for word)  [Yes, let's plan] [No, use the link]
Organiser ── Yes
Tilly     ── the plan, when the vote closes   [Let Tilly pick] [Cancel plan]
Tilly     ── one message to forward to the crew, with a wa.me link that sends "JOIN <code>"

Friend    ── JOIN <code>                          (nothing is sent to anyone before this)
Tilly     ── the notice                           [Yes, let's plan] [No, use the link]
Friend    ── Yes
Tilly     ── "You're in for Wanjiru's dinner, Fri 4 Dec 8pm. Pick a spot, or send me a place idea."
             (a list of Tilly's picks and the ideas so far, with "Can't make it" in the list)
Friend    ── taps a spot (that is "I'm in" and the vote) or types an idea ("twende Kilimani Bistro")

cutoff    ── Tilly counts (huddle rules). The organiser gets: "Saffron Yard won: 3 of 4. Book a table
             for 4 at 8pm?"   [Book] [Pick another] [We'll walk in]
             No answer for 15 minutes: the leader is locked (plan/12 K2).
             Under 20 minutes to the start: no question, the leader is locked straight away.
lock      ── "It's on: Saffron Yard, Fri 4 Dec 8pm, 4 going. Map: ..."  to everyone who is in, once
Book      ── the plan goes to the booking flow as one hand-off; nothing is sent to a venue from here
3 hours before ── one reminder to everyone who is in
```

Typed words work as well as taps, in English, Swahili and Sheng: "ndio", "niko ndani", "siwezi kuja",
"nitachelewa", "funga kura", "weka booking tafadhali", "tutaenda tu", "badilisha saa tatu usiku".

## Files

| File | What it does |
| --- | --- |
| `types.ts` | The plan (a session), people in it, inputs and effects. All plain JSON. |
| `machine.ts` | **The state machine.** `transition(session, input, env)` is a pure function: the same inputs give the same new session and the same list of effects. No I/O, no clock of its own, sends nothing. |
| `budget.ts` | The message cap, in one place. |
| `huddle.ts` | The cutoff pick (plan/12 Simple mode). |
| `deadlines.ts` | The cutoff, the lock time and the close of ideas (plan/12 K1, K2, K3). |
| `time.ts` | Days and clock times in English, Swahili and Sheng ("saa mbili usiku" is 8pm; "saa moja kasoro robo" is 6:45). |
| `reader.ts` | What people type: start a plan, yes and no to the notice, in, out, late, "who's in", a place idea, the organiser's commands. Rules only. |
| `messages.ts` | Tilly's words and the buttons. The notice is C-WAC v1 word for word. Templates to use when the 24-hour window is closed. |
| `payload.ts` | Button ids `v1:pp:<action>:<plan>[:<place>]`, decoded and checked. |
| `service.ts` | `PeopleService`: turns a WhatsApp message into an input, runs the machine, carries out the effects through the gateway's own sender. Timers (`tick`). `summarySession` for the app. |
| `booking.ts` | `BookingPort`: where Book goes. Takes no venue number and no sender. |
| `suggest.ts` | `SuggestionProvider` and the fixture one (made-up Nairobi places by occasion). This is the switch for a model later. |
| `store.ts` | Plans as rows: `exportRows` / `importRows`, retention, forget. |
| `gateway.ts` | `PeopleGateway`: the gateway with this flow in front of the old user flows. |
| `sim.ts` | A made-up crew on the simulator, shared by the tests and `evals/people-run.ts`. |
| `../../evals/people-cases.ts`, `people-run.ts` | 68 scripted chats and the rule-based scorer. |

## The rules the code holds (and the test for each)

| Rule | Where | Test |
| --- | --- | --- |
| One message starts a plan with that time (Friday 8pm is 17:00Z) | `service.startPlan`, `reader.readStart`, `time.ts` | `done-when`: "one message starts a plan with that time"; `reader`: days and clock times |
| A friend gets nothing before JOIN; before the yes they get only the notice | `machine.join`, `budget.canSend` | `done-when`: "a friend gets nothing before JOIN" |
| STOP ends all messages at once, in every plan | `gateway.handleEvent` then `service.onStop`, `machine.stop`, the sender's own STOP check | `done-when`: "STOP ..." (six tests) |
| No friend gets more than 4 messages for one plan | `budget.ts` (kept slots), `machine.Out.send` | `done-when`: "no friend gets more than 4"; `machine`: 400 random runs |
| The cutoff picks by the huddle rules; "It's on" goes once to everyone in | `huddle.ts`, `deadlines.ts`, `machine.lock` | `machine`: the cutoff by the huddle rules; `done-when`: "the cutoff picks"; `apps/api/.../test-offline/huddle-parity.test.ts` (the engine's own functions on 2,000 random plans each) |
| Book hands the plan over once and sends nothing to a venue | `machine.organiserAction`, `booking.ts` | `done-when`: "Book hands the plan to the booking flow" |
| Taps are checked: the person must be in the plan, organiser buttons only from the organiser | `service.onTap`, `machine` | `service`: "taps are checked, never trusted" |
| What a person types cannot put a phone number, link or other people's words in a message | `reader.cleanPlaceName`, `messages.ts` | `reader`; `service` |
| No phone number, no message text and no friend's name is kept or logged | `types.ts`, `store.ts`, the logger | `service`: "what people type cannot ...", "state, retention and deletion" |

### The message cap

A friend never gets more than 4 messages for one plan (plan/13: "capped at 4 messages a friend a plan").
Everything Tilly sends counts: the notice, the welcome and vote, a vote prompt, "It's on", a reminder, a
cancel notice, a thanks. Two slots are kept: "It's on" and the reminder. An optional message goes only if
it leaves them free. So a first-time friend gets: the notice, one welcome-and-vote message, "It's on", one
reminder. A friend who already said yes to the notice (a second plan) has a spare slot. When a message does
not fit, nothing is sent (the machine says `capped`; the service counts it).

The one message outside the cap is the **confirmation after STOP**, which the gateway sends ("Done. You
won't get any more messages ..."). It is the law-mandated answer to a STOP, and after it nothing more is sent.
The organiser is not a friend: a safety net of 12 messages a plan, with the decision, the booking news and
the reminder kept.

### Consent

- The first reply to anyone who writes to plan is the C-WAC v1 notice with two buttons. The organiser's
  version has the first line "I can plan this with you here and with your friends who join."
- Nothing else is done with what a person writes until they say yes: no vote, no idea, no count. A typed
  yes or no is accepted only when the whole message is one (yes, ok, ndio, no, hapana ...).
- A yes is written to the consent log (`wa_plan_updates`, notice `c-wac-v1`); the new consent type
  `whatsapp_chat` in the `consents` enum is B08's to add (docs/legal/07). A person who already said yes is not
  asked again; after STOP (which withdraws it) they are asked again.
- A friend who says no gets one line ("I won't message you again") and nothing more.
- The organiser's own words in the first message ("dinner Friday at 8") are read in memory to make the plan's
  draft; the draft is dropped if the organiser says no. No text is stored.

## Hooking it up

`PeopleGateway` replaces `Gateway`. It needs a booking port and a suggestion provider (both default to
in-memory ones for the simulator). The API worker builds it in `apps/api/src/modules/whatsapp/runtime.ts`
with `DbBookingPort` (one `whatsapp_agent_events` row) and the fixture suggestions, and keeps the plans in
`whatsapp_state` (kind `peopleSession`, needs `people.migration.sql`). See that folder's README.

```ts
const gw = new PeopleGateway(cfg, { clock, transport, people: { booking, suggestions, enabled: true } });
await gw.handleWebhook(raw, signature);   // as before
await gw.tick();                          // every minute: ideas close, the cutoff, the lock, reminders
```

## Assumptions made (the brief said not to guess where it was unclear, so each is a line to confirm)

1. **"The huddle rules" are Simple mode** (plan/12, and `packages/huddle-engine/src/v2/decide.ts`
   `decideSimple`): most picks; a tie to the organiser's pick, then the better fit; nobody picked: the first
   option stands. The cutoff and lock times are K1 and K2, close of ideas K3. A parity test runs the engine's
   functions and this copy on the same random plans and needs the same answer.
2. **"It's on" goes out at the lock, not at the cutoff.** At the cutoff the organiser is asked; if they answer
   (Book, Walk in, or a typed lock) it goes at once; if not, 15 minutes later (K2), so a friend is never told
   a place the organiser might change a minute later and would then have to be told again (the cap).
   Under 20 minutes to the start there is no question and no wait (DECISIONS #58): the vote closes, the leader is
   locked, and everyone hears "It's on". The organiser's copy says why, with Book and We'll walk in. A place the
   organiser switches to that late is locked at once too. If nobody named a place, the organiser is still asked.
3. **Friends who send JOIN count as in only after they say yes to the notice.**
4. **Picking a place is also saying "I'm in"** (Simple mode: one tap is the RSVP and the vote). "Can't make it" is a row in the list.
5. **A friend's idea is a vote for it.** At most 2 ideas a friend, 8 places in all; ideas close 30 minutes before the cutoff (K3); off unless the organiser asked for suggestions.
6. **4 plans a month an organiser** (decision 36, B-5): the fifth gets one line.
7. **The plan link in the "No, use the link" reply** is `<planLinkBase>/<code>`. The 1:1 plan lives in this flow's own store, so that page needs the app plan with the same code to exist (see Limits, 4).
8. **The reminder** is one message, 3 hours before the plan (not earlier than 10 minutes after the lock). Plan/13 says "reminders follow"; the cap leaves room for one.
9. **Friends' names are not kept.** The organiser's first name is (for "Wanjiru's dinner") and goes 30 days after the plan. The organiser is told how many are in, not who.
10. **English replies only.** Swahili and Sheng are read; Tilly answers in English.

## Known limits

1. **The organiser's decision prompt needs a template.** Free text is allowed only inside the 24-hour window.
   A plan made a day ahead reaches its cutoff more than 24 hours after the organiser last wrote, so the
   prompt ("X won. Book?") cannot go; the leader is locked 15 minutes later, "It's on" goes (template) and the
   organiser can type "book" or "walk in" (which opens the window). Anything the organiser writes while the plan waits for them also gets the prompt they missed (tested). The fix is one utility template,
   `plan_decision`, with three quick-reply buttons. `messages.templateFor` already uses it as soon as it is in
   `TEMPLATES`. Proposed wording (utility; `meta/` is not in this part's folders):
   `Your {{1}} plan: {{2}} leads with {{3}} of {{4}} in. Tap to book, pick another or walk in. I lock it at {{5}} if I don't hear from you.`
   Buttons: Book · Pick another · We'll walk in. Examples: `Dinner`, `Saffron Yard`, `3`, `4`, `3:15pm`.
2. **Plans are in the gateway's memory and rows;** the table that holds them in the API needs
   `apps/api/src/modules/whatsapp/people.migration.sql` moved into `supabase/migrations` (the check on
   `whatsapp_state.kind`). Until then the flow works on the simulator and in memory but a restart loses open plans.
3. **No app Plan is created.** A WhatsApp plan lives in this flow's store and the app lists it
   (`GET /me/whatsapp/plans`). Creating a B09 Plan so the app, the guest page and `notify` see the same plan is the
   next step; a `PlanPort` beside `BookingPort` is the place.
4. **The booking agent does not read `book_requested` yet** (stream `booking`, type `book_requested`). B29
   must pick the row up, ask the organiser to approve the request (plan/01 6.4) and only then write to the venue.
5. **Tilly's suggestions are the fixture ones.** The `SuggestionProvider` is the switch to services/agents' suggest agent.
6. **Voice, photos and posters from a person in a plan** are not read here; a poster goes to the gateway's poster flow (its replies are not plan messages).
7. **Unclear typed text** gets a one-line pointer only when the person has a spare message; otherwise silence. A person in a plan who writes "find me a place" gets that line, not the gateway's app pointer.
8. **Sheng is read by lists of words,** not by understanding. New slang will be "other" until a word is added to `reader.ts`.
9. **A time change after "It's on"** tells people who are in again (a second "It's on") only if their budget has room.
10. **A person in a 1:1 plan and an old Huddle plan:** typed words go to the 1:1 plan first.
11. **The organiser must have written (or tapped) recently** for free text to reach them; otherwise a template, or nothing (the machine counts it).
12. Not run here: the API module's existing database tests (need Docker and the local Supabase). The new SQL ran on a scratch Postgres 16; see `apps/api/src/modules/whatsapp/README.md`.
