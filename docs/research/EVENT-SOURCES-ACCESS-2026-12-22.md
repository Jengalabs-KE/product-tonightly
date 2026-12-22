# Reddit counts, Meetup events and allevents.in: what it takes (PF42, PF43)

All links read on 22 December 2026. No account was created, no terms were accepted, no event listings were fetched and nothing was sent.

**How sure:** **[read]** means we read the site's own page. **[search]** means it comes from web search results, mostly other people's pages. Check a [search] point before spending money on it.

## Short answer

| Source | Account? | Cost | May Plansy use it today? | Our advice |
| --- | --- | --- | --- | --- |
| Reddit counts | Yes, plus a written agreement | No price published | **No** | Leave off. It may not be possible to get in at all |
| Meetup events | Yes, with Meetup Pro | Paid. About US$55 per group per month [search] | **Not until Meetup Pro is bought and the licence is read** | Leave off. High cost, few events |
| allevents.in | Yes, for its official API | 100 free trial credits, then paid. Prices show only after sign-up | **Its pages: no. Its API: yes under a key, but storing and showing rights are not published** | Send the message below first |

## 1. Reddit mention counts

**Account.** A Reddit account and a registered app. Commercial use also needs a separate agreement with Reddit [read].

**Cost.** The [Data API Terms](https://redditinc.com/policies/data-api-terms) (last revised 20 July 2026) let Reddit charge fees at rates it sets. No price is published there [read]. Figures on other sites are not confirmed by Reddit.

**Is our use allowed?** No, not without that agreement.

- Data API Terms: commercial use needs a separate agreement with Reddit [read].
- [Developer Terms](https://redditinc.com/policies/developer-terms) (last revised 24 March 2026): the same [read].
- [User Agreement](https://redditinc.com/policies/user-agreement) (effective 15 December 2026): no collecting data by any means, except as its terms or a signed agreement permit [read]. So reading pages instead of using the API is not a way round.

**Can we still get in?** Perhaps not. Several pages say Reddit stopped taking new requests for public API access on 31 October 2026, that unregistered apps lose access from 12 January 2027, and that public access ends in March 2027. Commercial users are pointed to a contract [search] ([one account](https://dev.to/pikacho/reddit-api-pricing-in-2026-the-free-tier-commercial-access-and-what-a-real-pull-costs-4b2k), [another](https://viralis.space/articles/reddit-public-api-shutdown)). We could not confirm these dates on a Reddit page.

**Limits.**

- About 100 requests a minute for approved free use [search]. A commercial agreement sets its own. Our job makes about 30 an hour.
- Delete data that is no longer needed. When access ends, delete stored content, including data derived from it [read]. Our counts would go too. The `purge-source` command already removes them.
- No training of AI models on user content without the rights holders' permission [read].

**Not found.** Reddit's help centre refused our reader (error 403), so we did not read the [Responsible Builder Policy](https://support.reddithelp.com/hc/en-us/articles/42728983564564-Responsible-Builder-Policy) or the API wiki.

**What Nilay would do**

1. Decide whether this is worth a paid contract. If not, stop: the job stays off.
2. In a browser, open the Responsible Builder Policy link above and find the commercial access request. Some reports say the form sometimes fails to send [search].
3. Ask for this: a commercial app that reads r/Nairobi and r/Kenya through the Data API, about 30 requests an hour, keeps only daily counts of venue and event names (no usernames, text, post ids or links), trains no model on it, and deletes on request.
4. If Reddit agrees in writing, record the answer and date in `DECISIONS.md`. Check the price before accepting.
5. Then follow "Switch on" under "Reddit mention counts" in `services/discovery/README.md`. The job is already built.

## 2. Meetup events

**Account.** A Meetup account with Meetup Pro, then an OAuth client (the keys for the API). Meetup's [API page](https://www.meetup.com/graphql/) offers API access as part of Pro [read]. Its help centre says the person who creates the client needs Pro [search].

**Cost.** Paid. About US$55 per group per month, or US$47 per group per month on a six-month term [search] ([price summary](https://whos-in.app/blog/meetup-pricing-guide-2026)). No Kenya price was found. Pro is sold to organisers per group, so Plansy would probably need a group of its own. We could not confirm that.

**Is our use allowed?** Not settled.

- [Meetup API License Terms](https://help.meetup.com/hc/en-us/articles/360028705532-Meetup-API-license-terms): the licence is limited and revocable, for apps related to Meetup events and groups. Storing data is allowed only as far and as long as the law allows, including data protection law [search]. Meetup's help centre refused our reader (403), so read this page yourself before paying.
- Meetup's terms of service bar taking data for a commercial purpose they do not permit, including by scraping [search].

**Limits.** 500 points of queries in any 60 seconds ([API guide](https://www.meetup.com/graphql/guide/)) [read]. Access tokens last one hour ([authentication page](https://www.meetup.com/graphql/authentication/)) [read].

**Not found.** Whether the API can list all public Nairobi events, and not only those of our own groups. The guide's examples are about a Pro organiser's own network.

**What Nilay would do**

1. Read the License Terms link above in a browser.
2. Before paying, ask Meetup support two questions: can a Pro API key search all public events in Nairobi, and may a commercial app store and show their name, time, place and link?
3. Only if both are yes: create a Meetup account, start Meetup Pro (check the price on screen), and create the OAuth client at <https://www.meetup.com/api/oauth/create/>. It asks for an app name, website, redirect address and reason for use [search].
4. Put the keys in the server's env file. Never in git or chat.
5. Ask for the reader to be built. There is none today.

**Free route meanwhile:** ask Nairobi organisers for their own calendar feeds, or to post their events to us.

## 3. allevents.in

**What changed.** Earlier plans say allevents.in sells a data licence with no price shown. It now also has a self-serve [developer API](https://developer.allevents.in/), and its [robots.txt](https://allevents.in/robots.txt) sends anyone who wants event data there or to support@allevents.in [read].

**Account.** Yes: an AllEvents account, a verified mobile number and an API key [read].

**Cost.** 100 trial credits, no card. The trial does not renew. Then a paid plan, paid through Stripe. Plans, prices and the credits each call costs are shown only after sign-up ([docs](https://developer.allevents.in/docs.md)) [read]. One other site quotes from US$500 a month for an older kind of licence; not verified [search].

**Is our use allowed?**

- **Reading its web pages: no.** The [Terms of Use](https://allevents.in/conditions) bar crawling, scraping or spidering any page, by hand or by machine. They also bar training AI models on the content [read].
- **Using the API: yes, with a key.** It is offered for event discovery apps, including "what can I do tonight?" [read].
- **Not published:** we found no API licence. So we do not know whether Plansy may keep events in its own database, show images and descriptions, mix them with other sources, or what must be deleted when a plan ends. Ask before building.

**Limits** (from the docs) [read]

- Calls per minute and per day depend on the plan. The trial also has an hourly limit. No numbers are published.
- Each plan covers chosen countries, states or cities, and not every plan includes every call.
- Keep their links as sent: they carry a tracking code that names our account.
- Remove events once they have ended.
- Emails, phone numbers and links inside descriptions are partly hidden.
- Call only from our server. Keys never go in an app.

**What Nilay would do**

1. Send the message below to support@allevents.in, or use <https://allevents.in/contact>.
2. When they answer, record the price and the permissions in `DECISIONS.md`.
3. If you want to see Nairobi coverage first: read the terms shown at sign-up, then sign in at <https://developer.allevents.in/>, verify your number, create a key and claim the 100 trial credits. Stop there; do not pick a paid plan yet.
4. Confirm again that you want a reader built (`DECISIONS.md` #53). There is none today.

### Draft message (not sent)

> **Subject:** Event feed for Plansy, Nairobi
>
> Hello,
>
> I am building Plansy, an app that helps friends decide what to do tonight. We launch in Nairobi. We would like to show events from AllEvents, with a link back to your event page.
>
> Could you tell us:
>
> 1. Do you offer a feed or API plan for Nairobi, or all of Kenya? What does it cost per month?
> 2. About how many upcoming Nairobi events does it hold?
> 3. In a commercial app, may we store event name, time, venue, price and your link, and refresh them daily?
> 4. May we show your images and descriptions? What credit do you want?
> 5. May we show your events alongside other sources and merge duplicates?
> 6. What are the rate limits, and what must we delete if we stop?
> 7. Please send the licence terms that apply to the API.
>
> We do not read your website pages by machine.
>
> Thank you,
> [name]
