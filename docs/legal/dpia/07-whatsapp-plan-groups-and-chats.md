# DPIA 7. WhatsApp: planning chats with Tilly and Plansy Plan groups

> **Draft, not legal advice; for review by a Kenyan advocate.** **DRAFT for the advocate (decision 21).** Version 0.1, 30 Nov 2026. Record of processing rows P16 (part), P31 and P32. Source: decision 36, audit `docs/product/audits/2026-11-30-group-flow-and-whatsapp-group-mode.md` sections 3 and 4.

## 1. What and why

Two ways to run a plan inside WhatsApp, so a crew does not need the app.

**A. Free mode: 1:1 chats with Tilly (MVP beta).** The organiser writes to the Plansy people number ("start our planning session for dinner Friday at 8"). Tilly writes one message for the organiser to forward to the crew's own group. Each friend who wants to taps a wa.me link and sends "JOIN K7Q2". Tilly then runs RSVP, time, ideas, the vote, the booking tap (organiser only), reminders and square up, each in that person's own chat. Plansy never sees or posts in the crew's own group.

**B. Paid mode: Plansy Plan groups (V1, only if the hand-run test passes, Meta grants the Official Business Account badge, and the advocate agrees).** Plansy creates a WhatsApp group for one plan on a **third number** used only for groups. Each member says yes in their own 1:1 chat (C-WAG) and then gets the invite link. Tilly posts in the group and acts on messages addressed to it. Plansy deletes the group 48 hours after the night.

**C. Hand-run test (pilot stage A, before any build).** A desk person runs Plan groups for 6 to 10 crews from a WhatsApp Business app number, after each member's yes (C-WAG-T). In half the crews the desk number joins the crew's own group.

- **Data:** phone numbers and WhatsApp names; message bodies; RSVPs, votes, ideas; private plan answers given in 1:1 (budget, "not tonight", and things that may reveal health or faith, such as "no pork" or "no alcohol"); booking and bill details; in groups, a count of dropped messages and the group ID.
- **People:** organisers; friends, many with **no Plansy account** and who never saw our terms; in groups, every member; people **named** by members who are not in the chat at all.
- **Providers:** Meta Platforms (WhatsApp Business Platform, outside Kenya); the AI model provider (open-weight models, decision 33; region not chosen).

## 2. Necessary and proportionate?

- **Optional.** Every step also works on the plan link page or in the app. Saying no to C-WAC or C-WAG never removes anyone from a plan.
- **People write first.** Plansy never messages a person who has not written to it. In groups, Plansy cannot add anyone (Meta's rule) and never tries.
- **Narrow reading in groups.** Every group message reaches our webhook, so a rules filter (no AI) runs first and keeps only: messages starting with "Tilly" or "Plansy", replies to Tilly, and short answers (1, 2, 3, IN, OUT, a time) within 30 minutes of Tilly's question. All else is dropped in memory: not stored, not logged (count only), never sent to a model. This copies Telegram's bot "privacy mode" and Meta AI's "only tagged messages" rule, which crews will expect.
- **No crew groups.** Plansy is never added to a crew's own group in the product (Meta does not allow it, and decision 36 bans unofficial tools). The only exception is the hand-run test, with every member's yes first and a person, not an AI, reading.
- **Short life.** Group deleted 48 hours after the night; message bodies 30 days; plan record 12 months, the same as plan chat today.
- **Caps.** Friends get at most 4 Plansy messages a plan in free mode; at most 8 Tilly posts per Plan group; quiet hours (decisions 11 and 13).
- **Could we do it with less?** The link card alone (option D) uses no chat data at all and stays the default for anyone who does not want a chat. Chats and groups exist because the organiser's pain (chasing, counting, booking) is real and the founder decided to offer them (decision 36).

## 3. Risks and measures

| Risk to people | L | S | Measures |
| --- | --- | --- | --- |
| A person is pulled into processing by someone else's choice (the organiser) | M | M | Each person says yes themselves (C-WAC, C-WAG); the organiser's yes never counts for others; nobody is added to a group; test that no invite link is sent without a C-WAG row for that number (WG5) |
| Plansy reads private group talk that is not about the plan | H (every message arrives) | M | Rules filter before anything is stored; drop in memory; logs hold counts only; Fable review of the filter (WG5); fake-group tests with off-topic, gossip and money messages that must leave no trace in the database, logs or model calls |
| A message wrongly kept (a bare "2" or "8pm" that was not an answer) | M | L | 30-minute window only after a Tilly question; bare answers kept only if they match the open question; kept text deleted at 30 days |
| Members see each other's phone numbers | H (WhatsApp shows them) | M | Told plainly in C-WAG before joining; people who want to stay hidden vote by 1:1 or link; 8-person cap; advocate question on who is responsible (README question 16) |
| Sensitive data posted in the group or said in 1:1 ("I'm fasting", "no pork", "I'm pregnant") | M | M | C-WAG tells people to keep private things to 1:1; in 1:1 these are private plan answers for this plan only (30 days), never shown to others, never saved to a profile without C-SEN; the model gets them only as filter flags where possible |
| People named who are not in the chat ("Brian is coming") | M | L | Kept as a head-count note on the plan only; no profile; never messaged (README question 17) |
| Friends with no account never see our terms or notice | M | M | C-WAC carries the short notice and a link before Tilly acts; consent stored against the hashed number |
| People under 18 join | L | M | The line in C-WAC and C-WAG: from 13, under 18 with a parent's or guardian's permission (decision 58). 18+ and 21+ places are left out for anyone who said they are under 18. The advocate checks this before launch |
| Messages leave Kenya (Meta, model provider) | H | L | Recorded as transfers (`08` s.3); model gets kept text without phone numbers; provider contract with no training (decision 33 hosts) |
| Group content kept after the night | L | M | Group deleted 48 hours after; members warned 24 hours before; job and test that deletes the group and its kept messages on time |
| A member wants to keep the group (Plansy cannot leave without deleting it) | M | L | Warned in C-WAG and a day before; members can copy what they need or start their own group (README question 21) |
| Desk person in the hand-run test sees everything | H | M | C-WAG-T says so plainly; one No means no crew group; company phone, screen lock, confidentiality note; chat deleted 48 hours after the night; only anonymous notes kept |
| The group number is reported or blocked, hurting the booking number | M | M (service) | Third number only for groups (decision 36, B-8); caps; off-topic messages ignored |
| Withdrawal not honoured | L | M | STOP in 1:1 removes the person from the group and stops reading; leaving the group stops it; withdrawal row written at once |

## 4. Residual risk

**Free mode (1:1 chats): low to medium.** It is like today's WhatsApp service (P16), with more people who have no account. **Plan groups: medium**, because every message reaches us and members' numbers are shown to each other. **Hand-run test: medium**, for a short time and small numbers, with a person reading everything.

Prior consultation with the ODPC: not expected for free mode. For Plan groups, ask the advocate (README question 3 and questions 14 to 23) before the V1 build; if needed, consult before group mode goes live.

## 5. Actions before launch

- [ ] B08: consent types `whatsapp_chat` and `whatsapp_group` (with `group_id`) in the `consents` enum.
- [ ] WG2: C-WAC on first contact; C-WAR asked in chat; no message to anyone who has not written first; message caps.
- [ ] WG5: the rules filter (Fable review); no invite link without a C-WAG row; fake-group tests showing dropped messages leave no trace; 48-hour delete job with a 24-hour warning; STOP removes the member.
- [ ] WG-T: C-WAG-T asked and recorded for every member; desk confidentiality note; chats deleted after the night.
- [ ] `01` section 2a published only for the parts that are live.
- [ ] Advocate's answers to README questions 14 to 23.

## 6. Sign-off

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| DPO | [ ] | [ ] | [ ] |
| Founder | [ ] | [ ] | [ ] |
