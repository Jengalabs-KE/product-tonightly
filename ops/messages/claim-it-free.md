# "You're on Plansy, claim it free": message drafts

Drafts for the curator, desk and venue lead. Voice follows `brand/v2/BRAND-V2.md`: warm, decisive, calm, trustworthy, local. Sentence case. Digits for numbers. At most one exclamation mark. No emoji except in WhatsApp, and at most one there.

## Rules for every message

- **Send to business contacts only:** the number, email or account the venue publishes as its own. Never an owner's or staff member's personal number, even if someone gives it to us.
- **A person sends it** from the desk phone (WhatsApp Business app), the team inbox or the Plansy Instagram account. No bulk tools, no broadcast to people who never saved our number, no automation (decision #36).
- **Free means free.** Venues pay Plansy nothing (decision #37). Never hint at a fee, tier or "founding offer".
- **One message, one follow-up, then stop.** Log each send in the checklist (`claim_message`, `claim_status`).
- **Stop at once** on "stop", "no", "remove" or silence after the follow-up. "Remove" is a takedown request: hide the listing within 24 hours (handbook, section 5).
- **Placeholders** look like `<venue name>`. Links are the venue's own claim link from the console.
- Swahili versions: to be written by a native speaker and checked by the founder. Do not machine-translate.

## 1. WhatsApp, first message (to the venue's listed business number)

> Hi <venue name>, this is the Plansy team in Nairobi.
>
> You're on Plansy, a new Nairobi app where groups of friends pick a place, agree, and book. Your page is here: <claim link>
>
> Claiming it is free. You can fix your hours, menu and photos, and choose how groups book you.
>
> Reply **YES** from this number to claim it, or **STOP** and we won't message again.

Why it works: says who we are, what it is and what it costs in four lines. Before 1 March nobody uses the app yet, so never say groups "use it" or "are planning" there; say what it is for. "Reply YES from this number" is the claim check (decision #30).

## 2. WhatsApp, one follow-up (after 5 days, only if no reply)

> Hi <venue name>, a quick nudge from Plansy. Your free page is still waiting: <claim link>
>
> We open to our first groups on 1 March. Reply **YES** to claim it, or **STOP** and we'll leave you be.

## 3. After they reply YES

> Thanks, <venue name>. Your page is yours now. ✓
>
> Two quick things:
> 1. Check your hours and add your menu here: <venue page link>
> 2. May Plansy send group booking requests to this WhatsApp number? They come from Plansy's booking assistant, which is an AI, asking for a table for a named guest. You reply yes, no or another time, as you do today. Reply **BOOKINGS YES** or **BOOKINGS NO**. Reply **STOP** at any time and the requests end.
>
> No fees, no app to install.

Only a "BOOKINGS YES" sets `whatsapp_booking` to `yes`. The opt-in is recorded in the console, not here. The booking agent always says it is an AI in every message to a venue (`docs/product/07`, rule 3); this message tells the venue before it opts in.

## 4. Email (to the venue's published business email)

> **Subject:** <venue name> is on Plansy. Claim your page free
>
> Hello <venue name> team,
>
> Plansy is a new Nairobi app where groups of friends decide where to go and book it together. <venue name> is already listed, and we'd like you to have control of your page.
>
> Claiming it is free and takes about 2 minutes: <claim link>
>
> Once it's yours you can:
> - fix your hours, phone and booking method;
> - add your menu and confirm allergens, so groups with dietary needs can choose you;
> - say whether we may send group booking requests to your WhatsApp (they come from Plansy's booking assistant, which is an AI, for a named guest).
>
> We open a beta for 300 people on 1 March. Venues pay nothing, now or for bookings.
>
> If anything on your page is wrong, or you'd rather not be listed, just reply. We fix or remove it within 24 hours.
>
> Thanks,
> The Plansy team

## 5. Instagram message (from the Plansy account, by a person, to a business account only)

> Hi from Plansy. <venue name> is on our new app, where groups in Nairobi will pick a place and book together. Your page is free to claim: <claim link>. Fix your hours, menu and photos, and choose how groups book you. Not interested? Just say so and we won't message again.

## 6. Check call script (top-500 check, from the desk phone)

> "Hi, is this <venue name>? I'm calling from Plansy, a Nairobi app that helps groups of friends plan where to go. We list your venue and want to make sure the details are right. Do you have 2 minutes?"

If yes, ask, and note the answers in the console:

1. Are you open as usual this week? What are your hours, Monday to Sunday?
2. Is this the best number for bookings? Do groups book by WhatsApp, a call or a booking site?
3. Can you seat 6 people together? 8 or more?
4. Roughly what does one person spend on a meal and a drink?
5. For the collections, only if relevant: rooftop or terrace? Sunday brunch? Happy hour? Kids welcome? Can guests bring a birthday cake?
6. "Can we send you a link to claim your page for free? It lets you fix anything yourselves." If yes, send message 1 the same day.

If no or busy: "No problem. When is a good time to call back?" One callback, then mark `no_reply`.

Never ask for a person's name, personal number or email. If they offer one, do not record it.

## 7. In person or on a printed card (for venue visits)

> **You're on Plansy.**
> Plansy helps groups in Nairobi pick a place and book together.
> Claim your page free: <short link or QR>
> Fix your hours and menu. Choose how groups book you. No fees.

## 8. Reply when a venue reports something wrong

> Thanks for telling us, <venue name>. We've corrected it: <what changed>. You can claim your page free to keep it right yourselves: <claim link>

## 9. Reply to a removal request (takedown)

> Hello <venue name>, we've received your request and hidden the listing while we deal with it. It will be removed or corrected within 24 hours, and we'll confirm when it's done.
>
> If you'd rather keep a page you control, you can claim it free instead: <claim link>. Either way is fine.

Offer the free page once, never as a condition. If they want removal, remove it and add them to the opt-out list (handbook, section 5).

## 10. When a venue asks for something we don't do

- **"How much does it cost?"** "Nothing. Venues pay Plansy nothing for the page or for bookings."
- **"Can you make our rating higher?"** "No. Reviews and ratings never depend on anything a venue does or pays. Claiming lets you reply to reviews and keep facts right."
- **"Will you post on our behalf?"** "Not yet. Send us your posters and we'll list your events."
