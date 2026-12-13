# 05. Takedown and correction policy

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.2, 8 Dec 2026 (contact email filled in). Sources: `docs/product/08` (takedown in 24 hours), `docs/product/16` (takedown and opt-out), `plan/02` (`takedown_requests`, `source_optouts`, purge by source).

---

## Plansy takedown and correction policy

**Version:** [TD-1].

Plansy lists places and events from many sources and shows where each fact came from. If something about you, your venue, your event or your work is wrong or should not be here, tell us. **We act within 24 hours.**

### Who can use this

- **Venues and organisers:** wrong details, a cancelled event, or a listing you want removed.
- **Creators and rights holders:** your photo, poster, video or text used without permission.
- **Anyone:** your personal data (name, face, phone number) in a listing or a review.
- **Platforms and data owners:** content you say we should not hold.
- **Users:** reviews or posts that break the law (defamation, privacy).

### How to send a notice

- On any listing: tap **Remove or correct this**.
- Email: **support@nucleus.business** (write "Takedown" in the subject).
- WhatsApp: **[number]** (say "Takedown").
- Post: [address].

Please include: the link or name of the listing; what is wrong or what you want removed; why (for example, "I own this photo", "this is my personal number", "the event is cancelled"); your name and how to reach you; and for a legal claim, that the information is true to your knowledge.

### What we do

| Step | When |
| --- | --- |
| We confirm we got your notice | At once (automatic), with a reference number |
| **We remove or correct the item**, or hide it while we check | **Within 24 hours** |
| We tell you what we did, and offer a free claimed page if you run the venue or event | Within 24 hours |
| If we need more from you, or think the item should stay (for example, a true review), we explain why | Within 3 working days |
| Legal notices go to our founder and advocate | The same day |

### Never read my page again (source opt-out)

If you run a website or a public business page and want us to stop reading it, say so. We add it to our opt-out list. Every collection tool checks that list before it reads or publishes anything. It is permanent unless you ask us to start again.

### Data from third-party vendors

Some ratings and short review excerpts on Plansy come from a third-party data vendor. If you are a reviewer, a venue or the platform the data came from, you can ask us to remove an item or all data from that source. We can remove one item, or every item from one source, within 24 hours.

### Reviews written by Plansy users

We do not remove a review just because it is negative. We remove or hide reviews that break the law or our community rules. The author is told and can appeal once.

### Records

We keep a record of every notice and what we did for 7 years, to show we acted.

### Misuse

Sending false notices to remove true information about competitors breaks our terms. We may ignore repeat false notices.

---

## Internal procedure (not shown publicly)

1. **Intake.** All channels create a `takedown_requests` row with the item, requester, type (`correction`, `personal_data`, `copyright`, `platform`, `defamation`, `opt_out`), and the 24-hour due time.
2. **Triage within 2 hours** in staffed hours. Personal data and copyright: hide at once, then check. Corrections: fix from the venue's word, mark "from the venue".
3. **Personal data of non-users:** delete it, and add a rule so it is not re-imported (strip on import).
4. **Platform or vendor notices:** if it covers a whole source, run **purge by source** (deletes every value from that source and recomputes the listing). Tell the founder at once; this is part of the risk he accepted (`16-risk-acceptance-template.md`).
5. **Source opt-out:** add to `source_optouts`. Adapters check it before fetch and publish.
6. **Close** with a reply to the requester and a log entry. Breach of the 24-hour target is reported weekly.
7. **Escalate** any notice that mentions a court, a lawyer, the ODPC or a police matter to the founder the same day; do not argue the merits in reply.

Owner: [ops lead]. Back-up: the founder. Cover: [hours]; the 24-hour clock runs at weekends too.

## Notes for the advocate

- Is a 24-hour hide-then-check approach enough to rely on any intermediary or safe-harbour position in Kenya?
- Copyright Act 2001: do we need a formal notice procedure (counter-notice, put-back)?
- Defamation notices: our template reply.
