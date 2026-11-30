# Tilly and WhatsApp groups, and Tilly everywhere: research report

Written 30 Nov 2026 for Nilay. **Research, not a build request.** The group loop build is held until 7 Dec. The design built on this report is `docs/product/audits/2026-11-30-whatsapp-agent-design.md`.

**Nilay's question (30 Nov, his words):** "Can you research how we will get the agent in WhatsApp. I don't know how comfortable people are with adding an agent to the group chat. Is there anything like WhatsApp apps or a link or something like web app simple. Or they can add it back and remove once done. Please research how to do this best, and have it integrated. Research how e.g. in Slack it works that way we want like an agent we want a similar thing. Ensure it covers all cases and also would stick to the user and works well so it can just become natural to do that flow."

**Added the same day:** "Please ensure you research how we will best execute the agent on WhatsApp and also in the app itself or using web links etc." (Section 7.)

**Builds on, does not repeat:** the B48 audit (`docs/product/audits/2026-11-30-group-flow-and-whatsapp-group-mode.md`, section 3.1 "What Meta allows" and 5.3 "Will it be useful?"), decision 36 (free Tilly in 1:1 chats; Plansy-made Plan groups tested by hand first; no unofficial tools), `plan/12` (the light guest, "Get updates on WhatsApp", "a line the organiser posts"), `knowledge/research/2026-11-30-integration-workarounds.md` (test number, desk phone, link card).

**How to read the marks:** [M] Meta's or the platform owner's own page. [P] press or a study. [3P] a provider's or vendor's page. [bg] background knowledge, not re-checked today. **Unconfirmed** means we looked and could not find a source. All pages were seen on 30 Nov 2026 unless a date is given.

---

## 1. The short answer

1. **Nobody can add Plansy's number to a crew's own WhatsApp group.** Meta's Cloud API lets a business **create its own group**, with up to 8 people who join by invite link, and only with the blue-tick badge (OBA). Nothing lets people add a business's API number into a group they made. This is the same as B48 found, and it is still true today (section 2.1).
2. **There is no "WhatsApp mini-app".** Links in chats open in the phone's normal browser. A WhatsApp **Flow** is an in-chat form, but it works only in 1:1 chats, not in groups (section 2.3).
3. **So the "app inside the group" is a link.** That is how group tools get into WhatsApp: Partiful and Doodle by link; Kenyan chama tools through a WhatsApp chat (section 6). Our link already exists (B19, under 300 KB, with a link card). The one-tap, first-name-only version is G5 work.
4. **The Slack pattern carries over, but in a different place.** In Slack, Discord, Teams and Telegram a bot is invited in, sees only messages that mention it, answers privately when asked, and is removed in one step. On WhatsApp, the private part lives in **Tilly's 1:1 chat with the organiser**, and the shared part is **the link in the crew's group**. Tilly stays out of the crew's chat, which is also what removes the "it reads everything" worry (sections 3 and 4).
5. **People are uneasy about bots in friends' chats, and they misjudge what bots can see.** A 2026 survey of 374 people found that only 41.7% could say what a group bot could read (section 4). In Kenya, Meta AI's arrival in WhatsApp in 2025 set off viral warnings and fact-checks. "Tilly is not in your group" is the strongest trust message we have.
6. **Meta's AI rule allows Tilly, if Tilly stays a planning and booking helper.** The terms ban AI providers whose AI is "the primary (rather than incidental or ancillary) functionality". A going-out app's planning helper that refuses off-topic asks is incidental. Meta decides alone, so stay narrow (section 2.5).
7. **What makes it stick** is the organiser's job getting smaller each time: no chasing, no counting, no booking calls. Add the "It's on" and recap messages they can forward, and a "same crew again?" nudge on Thursday (section 6).

---

## 2. What WhatsApp allows a business number to do

### 2.1 Groups (Cloud API Groups API)

| Question | Answer | Source |
| --- | --- | --- |
| Who can use it | Only numbers with an **Official Business Account** (OBA, blue tick). Business verification and an approved display name are not enough. Not for WhatsApp Business **app** numbers, not for multi-solution numbers | [M] [Groups API overview](https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/); [3P] [Kapso, "WhatsApp Groups API in 2026", 6 Jun 2026](https://kapso.com/blog/whatsapp-groups-api-state-2026) |
| Since when | Groups API in Meta's changelog on 6 Oct 2025; now open to all OBA businesses | [M] [Changelog](https://developers.facebook.com/documentation/business-messaging/whatsapp/changelog/) |
| Who creates the group | The business, through the API. It is the creator and admin. One API business per group | [M] [Group management reference](https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/reference/) |
| Size | **8 participants** at most. Up to 10,000 groups per number [3P]. Whether the business counts in the 8: **unconfirmed** (one guide says yes) | [M] overview; [3P] Kapso |
| How people join | **Only by invite link** (sent with a fixed utility template from Meta's library, approval up to 24 hours) or a join request (auto-approved by default). **The business cannot add anyone** | [M] reference |
| Can a business number be added to **a user's existing group**? | **No route exists for an API number.** The API only covers groups the business creates. A WhatsApp Business **app** number is an ordinary WhatsApp account that a person can add to a group like any contact [bg; no Meta page found], but it may then be used only by a person by hand: no automation, no unofficial tools (decision 36) | [M] reference; `knowledge/research/2026-11-30-integration-workarounds.md` W4 |
| Remove people, close the group | Remove participants (up to 8 per call); delete the group. **No documented "leave" for the business**: to go, it deletes the group | [M] reference |
| Message types | Text, media, text and media templates; pin and unpin. **Not supported:** interactive messages (buttons, lists), commerce, authentication, calling, disappearing and view-once. Mentions and reactions: **unconfirmed** | [M] overview; [3P] Kapso |
| Does the business see every message? | Meta lists "receive group messages" (Meta's webhook is the feed of incoming messages to our server). Whether the webhook sends every message or only mentions and replies: **unconfirmed**. Plan as if every message arrives (the safe assumption for privacy) | [M] [Groups messaging](https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/groups-messaging) |
| Price | **Per delivered recipient**, at the 1:1 rate: a post to 6 people is 6 charges. Categories `group_marketing`, `group_utility`, `group_service`. From **1 Oct 2026** group utility messages are charged even inside an open window, and non-template replies are free only inside the **1,000 a month free tier per number**, shared with 1:1 replies; each group send uses one unit per recipient. Group utility does not get volume discounts | [M] [Groups pricing, updated 21 May 2026](https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/pricing) |

**Communities and Channels.** No Meta page lets a Cloud API number run a Community or post to a Channel. Third-party "Channel APIs" exist, but they run on WhatsApp Web automation, which is banned (decision 36). One developer reported a ban on 9 Sep 2026 [P: [Meta developer forum thread](https://developers.facebook.com/community/threads/1084199161066371/)]. Channels are one-way anyway: followers can only react, not reply [P: [TechCrunch, 17 Jan 2024](https://techcrunch.com/2024/01/17/whatsapp-launches-voice-updates-and-polls-for-channels)]. **Not useful for a plan.**

### 2.2 1:1 chats: interactive messages, polls, the 24-hour window

| Item | Fact | Source |
| --- | --- | --- |
| Reply buttons | Up to **3**, title 20 characters | [M] [Reply buttons](https://developers.facebook.com/docs/whatsapp/cloud-api/messages/interactive-reply-buttons-messages) |
| List messages | Up to **10 rows**, row title 24 characters, description 72 | [M] [List messages](https://developers.facebook.com/docs/whatsapp/cloud-api/messages/interactive-list-messages) |
| Polls | **No poll message type** in the Cloud API. Polls are a feature people use in their own chats. "Poll APIs" sold online run on WhatsApp Web automation: **do not use** | [M] (absence); B48 source 7 |
| Forwarded messages | When a person forwards a message to a business, the Cloud API marks it as forwarded (`context.forwarded`) but **does not say who wrote the original**. So Plansy cannot tell whose words a forward holds without asking | [M] [Webhooks: messages](https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks/components) [bg on the exact field; check] |
| 24-hour window | A person who writes to us opens a 24-hour window for free-form replies. Outside it, only approved templates. From 1 Oct 2026, replies in the window are free only up to 1,000 a month per number; utility templates in the window are charged | [M] [Pricing, effective 1 Oct 2026](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) |
| Kenya rates | Meta's pricing page lists **Kenya under "Rest of Africa"** (40 markets); only Morocco moved out of that region on 1 Oct 2026. The page shows no amounts; they are in Meta's rate card file. Press reports about KES 0.52 for utility and replies and about KES 3.2–3.3 for marketing. **Unconfirmed**: check against the Rest of Africa rate before budgeting | [M] [Pricing, effective 1 Oct 2026](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing); [P] [Tech-ish, 1 Oct 2026](https://tech-ish.com/2026/10/01/whatsapp-business-platform-charges-start-today-but-the-first-1000-replies-are-free/); [P] [Kenyans.co.ke](https://kenyans.co.ke/news/127393-how-much-kenyan-businesses-will-pay-send-whatsapp-messages-october-1) |
| Starting limits | New portfolios: 2 numbers, 250 people a day outside the window; verification raises this | `integration-workarounds.md` row "WhatsApp live numbers" [M] |

### 2.3 Flows, the in-app browser, mini-apps

| Item | Fact | Source |
| --- | --- | --- |
| **Flows** | Native forms inside a WhatsApp chat (screens, choices, text fields). Can be sent as an interactive message or **attached to a template** (a FLOW button), so they can open after the 24-hour window. Need business verification. All examples are **1:1**; nothing says they work in groups, and interactive messages are not allowed in groups, so **treat Flows as 1:1 only**. No separate Flow fee found: the message carrying it is billed as usual. Minimum app versions: **unconfirmed** | [M] [Flows](https://developers.facebook.com/docs/whatsapp/flows/), [Sending a Flow](https://developers.facebook.com/docs/whatsapp/flows/gettingstarted/sendingaflow) |
| **Where links open** | Links in chats open in the phone's **default browser**. WhatsApp is building an optional in-app browser for iPhone, not shipped as of 20 Oct 2026. Separately, CTA buttons in marketing or utility templates from big senders (1,000+ business-started conversations a day) open in a WhatsApp web view, and users can choose the external browser | [P] [MacRumors, 20 Oct 2026](https://www.macrumors.com/2026/10/21/whatsapp-developing-browser-for-chat-links); [3P] [Sprinklr help on WhatsApp in-app browser](https://www.sprinklr.com/help/articles/whatsapp-webview-support/whatsapp-business-webview-support-inapp-browser-iab/691304747e4ef1475ff48386) |
| **Mini-apps** | **No WhatsApp mini-app or in-chat web app feature exists** for businesses. Flows are the closest thing | Searched Meta docs and press; none found |
| **Catalogues** | A product list in a business's 1:1 chat. Commerce messages are **not allowed in groups** [M overview]. Not a fit for places or plans | [M] overview |

### 2.4 Links: wa.me, link previews, share sheets

| Item | Fact | Source |
| --- | --- | --- |
| wa.me with prefilled text | `wa.me/<number>?text=<url-encoded>` opens a chat with Plansy with the words typed; **the person presses send** (so they write first: the opt-in and the open window). `wa.me/?text=…` with no number opens a list of chats to send to; Meta's FAQ says "a list of contacts", and that it includes groups is [bg] (test it) | [M] [WhatsApp FAQ, click to chat](https://faq.whatsapp.com/5913398998672934) |
| Prefill length | Meta's QR-code page gives **140 characters** for prefilled QR messages. For plain wa.me links: **unconfirmed**. Keep JOIN texts short ("JOIN K7Q2") | [M] [QR codes](https://developers.facebook.com/documentation/business-messaging/whatsapp/qr-codes) |
| WhatsApp not installed | **Unconfirmed** on Meta's page. [bg]: the wa.me page offers to download WhatsApp or open WhatsApp Web | — |
| Link preview (card) | WhatsApp reads `og:title`, `og:description`, `og:url`, `og:image` from the page's `<head>`, **within the first 300 KB of HTML**. Image: absolute URL, **under 600 KB**, at least 300 px wide, ratio 4:1 or less. The preview is built **when the sender pastes the link**. Our B19 card is a 1200 × 630 PNG of about 84 KB: inside the rules | [M] [Link previews](https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews/); `apps/web/app/(guest)/README.md` |
| Usernames | WhatsApp usernames are rolling out (mainly Latin America, Aug 2026). Meta's changelog adds business-scoped user IDs (16 Nov 2026). Effect on wa.me links: **unconfirmed**. Phone-number links still work | [M] changelog; [3P] Gupshup, Infobip |

### 2.5 Meta's AI rule and what gets a number banned

**The clause.** Meta Terms for WhatsApp Business Platform, section on **AI Providers** (page "Last Modified: September 23, 2026"; [M] [Meta Terms for WhatsApp Business Platform](https://www.facebook.com/legal/Meta-Terms-for-WhatsApp-Business-Platform); text read through a summarising fetch, so check the exact words on the live page before quoting it to Meta):

> "Providers and developers of artificial intelligence or machine learning technologies, including but not limited to large language models, generative artificial intelligence platforms, general-purpose artificial intelligence assistants, or similar technologies as determined by Meta in its sole discretion ("AI Providers") are strictly prohibited from accessing or using the WhatsApp Business Platform, whether directly or indirectly, for the purposes of providing, delivering, offering, selling, or otherwise making available such technologies when such technologies are the primary (rather than incidental or ancillary) functionality being made available for use, as determined by Meta in its sole discretion provided, however, that such technologies may be made available to businesses in certain countries as set forth here. [...]"

What "certain countries" covers, and whether Kenya is one, is **unconfirmed**. The same terms ban **using WhatsApp Business Platform data to train AI models** (fine-tuning for your own exclusive use is allowed).

**What it means for Tilly.**

| Allowed (our reading) | Puts the number at risk |
| --- | --- |
| A going-out app's helper that plans one night: options, who's in, the vote, booking, reminders, the bill | Answering anything ("write my CV", "who won the match"): that is a general-purpose assistant |
| Saying it is an AI (our rule 3 in `docs/product/07`) | Marketing the number as "an AI you can chat with" |
| A model from any host as our provider ("you may retain an AI Provider as your Solution Provider") | Training any model on WhatsApp messages (our rule: never) |
| Messages to people who wrote first, or who opted in | Unsolicited messages, many blocks and "spam" reports: these lower the **quality rating** (last 7 days) and can cut limits or restrict the number [3P] [360dialog, quality rating](https://docs.360dialog.com/docs/messaging/capacity-quality-rating-and-messaging-limits) |
| Official Cloud API only | Any unofficial tool: WhatsApp Web automation, "poll APIs", group-joining bots (decision 36) |

**What happened since.** Italy's competition authority ordered Meta to suspend the policy in Italy (Dec 2025) [P] [TechCrunch, 24 Dec 2025](https://techcrunch.com/2025/12/24/italy-tells-meta-to-suspend-its-policy-that-bans-rival-ai-chatbots-from-whatsapp/). The European Commission opened a case (Dec 2025). Meta then let rival assistants back for a fee (4 Mar 2026). On 9 Jun 2026 the Commission ordered free access for rival general-purpose assistants while the case runs, and Meta said it would appeal [P] [The Next Web, 9 Jun 2026](https://thenextweb.com/news/eu-meta-whatsapp-ai-rivals-interim-order). This concerns **general-purpose assistants in the EU**. It changes nothing for Plansy in Kenya. **Unconfirmed:** whether Meta complied, and whether the 23 Sep 2026 revision changed the clause.

**Meta's own business agent.** Meta Business Agent (3 Jun 2026) answers customers for a business on WhatsApp, reached Kenyan businesses that month, and is free for now [P] [TechCrunch, 3 Jun 2026](https://techcrunch.com/2026/06/03/metas-ai-agent-for-whatsapp-business-is-now-available-globally/); [P] [Business Daily, 4 Jun 2026](https://www.businessdailyafrica.com/bd/corporate/technology/small-firms-get-meta-ai-agent-to-help-sell-goods-5485492). It is a venue's own customer-service bot, not a group planner. **Unconfirmed:** whether it works in groups. Our booking agent may soon be talking to Meta's agent on a venue's side; test that during G7.

---

## 3. The closest precedent: Meta AI in WhatsApp groups

| Point | Fact | Source |
| --- | --- | --- |
| How it is called | Anyone types **@Meta AI** in a group | [M] [WhatsApp, Meta AI](https://www.whatsapp.com/meta-ai/) |
| What it sees | Only messages where it is mentioned (B48 source 10). Summaries of unread messages use "Private Processing", which Meta says it cannot read; critics doubt it | [P] [EFF, Sep 2025](https://eff.org/deeplinks/2025/09/what-whatsapps-advanced-chat-privacy-really-does) |
| Can a group turn it off | **Advanced Chat Privacy** blocks Meta AI in that chat. By default any member can switch it on, and an admin can lock group settings. The "Ask Meta AI" bar itself could not be removed, which drew anger | [P] EFF; [P] [9to5Mac, 24 Apr 2025](https://9to5mac.com/2025/04/24/anger-as-meta-ai-chatbot-added-to-whatsapp-raising-privacy-fears/) |
| Kenya | Meta AI reached Kenyan WhatsApp in **June 2025** | [P] [Tech-ish, 19 Jun 2025](https://tech-ish.com/2025/06/19/meta-ai-whatsapp-kenya/) |
| How people feel | A viral message across Africa told people to switch on Advanced Chat Privacy to "stop Meta AI reading chats"; Africa Check called the warning misleading but said chatbots in WhatsApp do raise privacy issues | [P] [Africa Check](https://africacheck.org/fact-checks/blog/viral-whatsapp-warning-wrong-app-does-have-privacy-concerns) (undated) |

**WhatsApp's own group tools now cover part of a planner's job.** Polls with an end time that locks voting, hidden voter names, edits within 15 minutes, **@all** (pings even muted members; admins only in groups over 32), one tap to make a new group from an existing chat (Aug 2026), and events with reminders (2024–25) [M] [WhatsApp blog, Aug 2026](https://blog.whatsapp.com/your-group-chats-upgraded-introducing-better-polls-all-and-more); [P] [TechRepublic, Aug 2026](https://www.techrepublic.com/article/news-whatsapp-group-chat-collaboration-features-2026/).

**What this tells us:**

- Crews already have a free vote and a free AI in every group.
- Our value is what those lack: real Nairobi places that take a group tonight, a booked table, reminders that know the plan, and the bill.
- The "mention only" rule is the bar people will expect, and even Meta struggles to earn trust on it.
- Crews that decided with a WhatsApp poll need a quick "We decided in the chat" path into Plansy (`plan/12` row 1).

**Other AIs that live in group chats (2025–26):**

| Product | What it does | Source |
| --- | --- | --- |
| **Instinct** | An agent in iMessage groups that works for friends without an account: trips, tickets, carpools. Open to all iMessage users from 27 Oct 2026 | [P] [TechCrunch, 5 Oct 2026](https://techcrunch.com/2026/10/05/instinct-brings-its-ai-agent-to-group-chats-even-for-friends-without-an-account/) |
| **Poke** | The first third-party AI agent approved on Apple Messages for Business (Jun 2026) | [P] [AppleInsider, 4 Jun 2026](https://appleinsider.com/articles/26/06/04/first-ai-agent-for-messages-business-chat-approved-by-apple) |
| Roundup | The press now asks plainly whether people want "a company's AI" in their group | [P] [TechCrunch, 3 Oct 2026, "All the AI agents that can live in your text messages"](https://techcrunch.com/2026/10/03/all-the-ai-agents-that-can-live-in-your-text-messages/) |

**No adoption numbers are public** for any of them. iMessage lets any phone number be added to a group. WhatsApp's business platform does not.

---

## 4. How agents join group spaces elsewhere, and what carries over

| Platform | How it gets in, and who agrees | What it can read | How it is called | Private replies | How it is removed | Source |
| --- | --- | --- | --- | --- | --- | --- |
| **Slack** | Installed to the workspace (OAuth screen lists scopes) [bg]; then **a member invites it to each channel** (`/invite @app`). Not in the channel: it gets nothing | With `app_mentions.read`: **only messages that mention it**. Broader scopes read the whole channel [bg] | @mention, slash commands, the agent pane (top bar, App Home, split view); each chat with the agent is its own thread | **Slash command replies are ephemeral by default** (only the sender sees them); App Home is private per person | `/remove @app` or the channel's Integrations tab; admin uninstall [bg] | [M] [Slack app_mention](https://docs.slack.dev/reference/events/app_mention); [M] [Slash commands](https://docs.slack.dev/interactivity/implementing-slash-commands); [M] [Agents in Slack](https://docs.slack.dev/ai/developing-agents) |
| **Discord** | A server admin approves an invite link that lists permissions [bg] | Without the privileged Message Content intent, message text arrives **empty** except DMs, messages that mention the bot, and replies to it | Slash commands, buttons, menus, @mention | **Ephemeral flag**: only the caller sees the reply | Admin kicks it [bg] | [M] [Discord gateway](https://docs.discord.com/developers/events/gateway); [M] [Interactions](https://docs.discord.com/developers/interactions/receiving-and-responding) |
| **Microsoft Teams** | Installed into a team or group chat | **Only @mentions by default**; all messages only with resource-specific consent | @mention; cards | Not covered | Uninstall [bg] | [M] [Teams channel and group conversations, 27 Oct 2026](https://learn.microsoft.com/en-us/microsoftteams/platform/bots/how-to/conversations/channel-and-group-conversations) |
| **Telegram** | A member adds the bot [bg]; the bot's owner can block group joins | **Privacy mode (default)**: only commands, replies to the bot, and messages via the bot. Admin bots see all. The setting shows in the member list | Commands, inline buttons under its messages, **Mini Apps** (web apps opened inside Telegram from a link, which know which chat they came from) | A Mini App is a private view on shared state | Admin removes it [bg] | [M] [Bot features, privacy mode](https://core.telegram.org/bots/features#privacy-mode); [M] [Mini Apps](https://core.telegram.org/bots/webapps) |
| **LINE** | The business switches on "allow bot to join group chats" (off by default); **one official account per group** | Group messages by webhook | Messages | — | **The bot can leave by API** | [M] [LINE group chats](https://developers.line.biz/en/docs/messaging-api/group-chats/) |
| **WeChat** | A person forwards a mini program as a **card** into the chat [bg] | The mini program does not read the chat [bg] | Tap the card | The mini program is per person [bg] | — | **Unconfirmed** (official page did not load) |
| **Apple** | iOS 26 Messages has **native polls** (a person's tool, not a bot's). **Apple Messages for Business does not support group chats** | — | — | — | — | [P] [MacRumors, 9 Jun 2025](https://www.macrumors.com/2025/06/09/apple-announces-ios-26-messages-app-features/); Apple Messages for Business FAQ (search result, page not opened) |
| **Google Messages** | **A business cannot be in a multi-person RCS chat**. Google's own assistant in group chats: not confirmed as shipped | — | — | — | — | Google Messages help (search result, page not opened); [P] 9to5Google, Feb 2024 |

**Teams' install advice** is worth copying word for word in spirit: post one short intro when added, **name the person who added it**, say what it does, do not DM every member, and do not welcome-spam [M Teams page above].

### What carries over to WhatsApp

| Pattern | Where it is proven | On WhatsApp for Plansy |
| --- | --- | --- |
| Invited by a person, into one space | Slack, Teams, Telegram | **Can't be done in the crew's own group with the API.** The nearest thing: the organiser "invites" Tilly to the plan by messaging Tilly or tapping "Plan with Tilly" |
| Sees only what is addressed to it | Slack, Discord, Teams, Telegram | **Better than mention-only: Tilly sees nothing in the crew's chat**, only what the organiser sends or forwards to it 1:1, and what friends tap on the link |
| Private replies on request | Slack ephemeral, Discord ephemeral, App Home | Tilly's **1:1 chat** with each person who wants it; private needs on the plan page "Only you see this" (B19) |
| A shared surface that opens from the chat | Telegram Mini Apps, WeChat cards | **The plan link with its card.** It opens in the browser, not inside WhatsApp, and must carry the plan code in the link |
| One intro, naming who added it | Teams | The link card says "Wanjiru's plan"; Tilly's first 1:1 message names the organiser |
| One-step removal | Slack, Discord, Telegram, LINE | **Nothing to remove** from the crew's group. In 1:1: STOP. In a Plan group: leave, or Plansy deletes the group after the night |
| Opt-in switch before joining groups | LINE, Telegram | C-WAG: each person's own yes before a Plan group (decision 36) |

**What does not carry over:** installing into an existing group, buttons in a group, ephemeral messages in a group, an in-chat mini-app, and a bot leaving a group without deleting it.

---

## 5. Comfort and trust: how people feel about a bot in a friends' group

### 5.1 Evidence

| Finding | Strength | Source |
| --- | --- | --- |
| "Bot Among Us": 374 people on five messaging platforms. Many did not know bots were in their groups; **only 41.7% correctly said what a bot could read**; concern rose sharply once they learned the real permissions. Telegram shows a bot's access only after it is added | **Strong** (peer-reviewed survey; not a behaviour study) | [P] [PoPETs 2026](https://petsymposium.org/popets/2026/popets-2026-0016.php) |
| Group-chat bot privacy is under-studied next to 1:1 chat, and no user study has tested how best to tell people what a bot can see | Medium (preprint) | [P] [arXiv 2410.06587, 2024](https://arxiv.org/pdf/2410.06587) |
| Press on Expedia's Romie (an AI you add to a group by phone number) asked whether travellers want an AI in the group | Weak (press) | [P] [Skift, 4 Jun 2024](https://skift.com/2024/06/04/what-it-means-to-add-expedias-travel-assistant-romie-to-your-group-chat) |
| Kenya: the Meta AI arrival and the viral "stop it reading chats" warnings (section 3). Public awareness of the Data Protection Act is "low to moderate" (focus groups) | Medium (NGO study, press) | [P] [Amnesty Kenya, Oct 2025](https://www.amnestykenya.org/wp-content/uploads/2025/10/DPA-Awareness-Perception-Study-Final.pdf) |
| Kenyan money groups (chamas) already run tools inside WhatsApp through bots (OneKitty, Kikundify) | Weak (vendor and press) | [P] [TechCabal, 1 Apr 2025](https://techcabal.com/2025/04/01/onekitty-crowdfunding-whatsapp-chatbots/) |

**Not found:** any study of spam, muting or leaving for bots in friends' groups; any study of Meta AI in groups in Africa; app-review analysis. Our pilot (WG-T and stage A) will be the first real evidence for Nairobi crews.

### 5.2 The worries, and the design choices that answer them

| Worry | Evidence | Answer, strongest first |
| --- | --- | --- |
| "It reads everything" | Most people misjudge bot access (PoPETs) | **Tilly is not in your group.** If ever in a Plan group: reads only what is addressed to it, drops the rest unstored (decision 36), and a visible "What Tilly can see" line in the first post |
| "A company in our chat" | Romie and Meta AI press; Kenyan hoaxes | The organiser chooses what to share: they forward a link, or forward one message to Tilly. Plansy is never a member of the crew's chat |
| "Who invited it?" | Teams' install advice | Every link and card says whose plan it is |
| Spam and noise | Teams' advice; quality-rating rules | No posts into the crew's group at all. In 1:1: a cap of 4 messages a plan for a friend (decision 36). In a Plan group: at most 8 posts (B48) |
| "My number is exposed" | WhatsApp groups show every number | The link needs only a first name (`plan/12` 1.4); Plan groups say so before joining (C-WAG) |
| "I can't get rid of it" | Meta AI's bar could not be removed | Nothing to remove from the crew's group. STOP in 1:1. Plan groups end 48 hours after the night |
| "Another app to install" | Partiful's growth on no-install links | Web link, no install, first name only |

---

## 6. Stickiness: what makes a group flow a habit

### 6.1 Precedents and how they enter WhatsApp

| Product | Entry into WhatsApp | Habit mechanic | Numbers | Lesson | Source |
| --- | --- | --- | --- | --- | --- |
| **Partiful** | The host pastes a link into any chat; guests RSVP with a phone number, no install | The host does the work; guests see who is coming; reminders and host "blasts" | About 500,000 monthly users in Q1 2025 (Sensor Tower estimate, up 400% in a year) | **A no-install link with social proof is the loop.** No bot | [P] [CNBC via NBC, 2025](https://www.nbcwashington.com/news/business/money-report/meet-partiful-the-gen-z-party-planning-staple-thats-taking-on-apple/3895482/); [P] [Sacra](https://sacra.com/c/partiful) |
| **Luma** | Event links | Event pages, sign-up, reminders | Claimed about 2M sign-ups a month (weak, Mar 2026 guide) | Works for public and work events, less for friends | [3P] [party.pro](https://party.pro/luma/) |
| **Doodle, When2meet** | A poll link pasted into the chat; participants answer without an account [bg] | One question (when), one link, results on one page | Not checked | The organiser shares one link; friends answer in seconds | [bg] |
| **Splitwise** | Invites by link or contact [bg] | An open balance brings people back | No public numbers ("millions" on the store) | **Something left open (a balance, a next plan) brings people back** | [P] [Product study, weak](https://thinkingcrayfish.substack.com/p/product-study-splitwise) |
| **Howbout** | Shared calendar and invites [bg] | "Who's free" across friends | Not checked | — | [bg] |
| **IRL** | Not confirmed | Group events | Claimed 12–20M users; the SEC says growth was misrepresented; coverage said 95% of users were fake (disputed). Shut down 2023 | **Count real repeat plans, not sign-ups** | [P] [Fortune, 25 Jun 2023](https://fortune.com/2023/06/25/irl-shutting-down-startup-admits-95-percent-of-messaging-app-users-were-fake/); [M] [SEC complaint, 2024](https://sec.gov/files/litigation/complaints/2024/comp-pr2024-92.pdf) |
| **Geneva** | Not confirmed | Group and community chat | Bought by Bumble, May 2024 | A separate group app is hard to sustain on its own | [P] [TechCrunch, 20 May 2024](https://techcrunch.com/2024/05/20/bumble-buys-community-building-app-geneva-to-expand-further-into-friendships) |
| **Kenyan chama tools** (OneKitty, Kikundify) | A bot the group's members message, with M-Pesa | Contribution reminders, balance questions | No public numbers | **Money groups already accept a WhatsApp tool** if it saves the treasurer work | [P] TechCabal, Apr 2025 |

### 6.2 What makes it a habit (our synthesis; the Hook idea of trigger, action, reward, investment is from Nir Eyal's "Hooked", 2014 [bg])

1. **The planner is the user.** One person always plans (`plan/12`, the Reaper review). The habit is theirs. Make their job smaller every time: Tilly chases, counts, books and reminds.
2. **The trigger is already there.** Someone says "what are we doing Friday?" in the group. The organiser's reflex should be "I'll ask Tilly": one message or one tap.
3. **Friends' action is one tap, no install, no account.** Every extra step loses the quiet friends (B48 2.2).
4. **The reward is visible in the group.** The "It's on" card with the place, time and "Booked" lands in the crew's chat, posted by the organiser, who looks good for it.
5. **The night itself is the proof.** Reminders, "leave now", the bill split. A plan that ends in a real table is the reason to come back.
6. **Something stays open.** A recap next morning (photos, the split, "Did you go?") and "Same crew again?" on Thursday. Splitwise's open balance is the model.
7. **Defaults grow with use.** "Same as last time", the crew remembered from who tapped, and favourite areas. The second plan is faster than the first.
8. **Count repeat crews, not sign-ups** (IRL). `plan/13`'s test already does: the same crew plans again within two weeks.

---

## 7. Tilly everywhere: app, web links and WhatsApp

### 7.1 What exists or is planned

| Surface | What Tilly does there today or in the plan | Source |
| --- | --- | --- |
| **App** (iOS, Android) | The Ask bar and Tilly chat (stream of answers), voice Asks, the Take helper, **Tilly's picks for a plan** (up to 3, then 2 "More ideas"). Caps: members 20 Asks a day, 5 live web Asks, $0.50 a month of Tilly | B28 on `origin/oracle/tonightly-tilly-live`, `apps/api/src/modules/ask/README.md` |
| **Web link** (no install) | The plan page `/p/<code>` and party page (B19): RSVP, vote, private needs, "It's on". **Web guests in a plan get 20 Asks a day** (no live web); signed-out visitors 10 a day | B19 README; B28 README |
| **WhatsApp 1:1** | Narrow business service on the people number: JOIN, votes, reminders, booking news, posters; free planning with Tilly from one message (decision 36, WG2) | `services/whatsapp/README.md`; B48 3.3 |
| **WhatsApp Plan group** | Later, only if the test passes, the badge comes and the advocate agrees | Decision 36 |

### 7.2 Platform facts that shape the hand-offs

| Item | Fact | Source |
| --- | --- | --- |
| Links from WhatsApp | Open in the default browser (section 2.3). So the plan page runs in Chrome or Safari, with the person's normal cookies | [P] MacRumors, 20 Oct 2026 |
| Universal Links / App Links | Should open the app if installed when tapped from a chat that hands the link to the system. Inside a web view they often do not [3P]. **Unconfirmed for WhatsApp: test on real phones** | [3P] [link.boo guide](https://link.boo/guides/open-in-app-from-web) |
| **iOS App Clips** | Up to 15 MB (iOS 16+), or 100 MB if launched only from links on iOS 17+. Need an App Store Connect setup, an associated domain and a paid Apple developer account. **Whether a link tapped in WhatsApp shows the App Clip card: unconfirmed** | [M] [Apple, maximum build file sizes](https://developer.apple.com/help/app-store-connect/reference/maximum-build-file-sizes/) |
| **Android Instant Apps** | **Gone.** From December 2025 they cannot be published and Play no longer serves them; Google says use deep links | [M] [Google Play Instant, updated 24 Jun 2026](https://developer.android.com/topic/google-play-instant) |
| Apple rule on third-party AI | 5.1.2(i): "You must clearly disclose where personal data will be shared with third parties, including with third-party AI, and obtain explicit permission before doing so." AI and user-content apps need filtering, a way to report offensive content, and blocking (1.2, 4.7) | [M] [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) (date of change unconfirmed) |
| Google Play rule on AI | "Apps that generate content using AI must contain in-app user reporting or flagging features" | [M] [AI-Generated Content policy](https://support.google.com/googleplay/android-developer/answer/13985936) (no date shown) |
| Kenya data law | Consent is per purpose (`docs/legal/07`): C-WAC for a planning chat, C-WAR for WhatsApp reminders, C-WAG per Plan group, C-NOT for push. Linking one person's WhatsApp number to their app account is processing the privacy notice must name | `docs/legal/07`, `docs/legal/01` |

### 7.3 What each surface costs to run (per plan, crew of 6)

From B48 5.1 (Kenya rates reported, not confirmed; KES 129 = $1):

| Surface | Cost per plan | What drives it |
| --- | --- | --- |
| App and web link only | About **KES 0.1** | Model calls only (open-weight models, decision 33) |
| + Organiser on WhatsApp 1:1 | About **KES 8** | About 15 messages to the organiser, after the 1,000 free a month |
| + every friend on WhatsApp 1:1 | About **KES 25** (B48 costed 4 messages a friend; with the `plan/12` 1.7 set of 2–3 it is nearer KES 20) | Messages to friends plus reminder templates |
| Plan group (later) | About **KES 40** | Every post charged per member |

**WhatsApp fees, not the AI, are the cost.** Every friend we move from WhatsApp to the link saves money, and every organiser we keep on WhatsApp buys the habit.

---

## 8. Could not confirm (check before building)

1. Whether the business counts in the Groups API's 8 people.
2. Whether the Groups webhook sends every message or only mentions and replies.
3. Mentions and reactions by the business in groups.
4. The business leaving a group without deleting it (assume it cannot).
5. Flows in groups (assume 1:1 only) and the minimum app versions for Flows.
6. Meta's own Kenya rates for each category (read the rate card).
7. wa.me behaviour when WhatsApp is not installed; the prefill length limit for plain links.
8. The effect of WhatsApp usernames on wa.me links.
9. Universal Links and App Links when tapped inside WhatsApp, on iPhone and Android (test on devices).
10. Whether a WhatsApp link shows the iOS App Clip card.
11. Whether a WhatsApp Business **app** account can be added to a group like any contact (believed yes; no Meta page found).
12. Whether Meta Business Agent works in groups, and how our booking agent fares when a venue uses it.
13. The exact current wording of the AI Providers clause (fetched via a summary; read the live page) and whether the EU interim order changed it.
14. Doodle, When2meet, Howbout and Splitwise facts (background knowledge only).
15. Any public adoption numbers for group-chat AIs (none found).
