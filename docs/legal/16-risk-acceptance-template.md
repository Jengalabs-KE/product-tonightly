# 16. Risk acceptance template: place, review and public-source data

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.3, 8 Dec 2026 (company filled in).

**How to use it.** The founder fills this in, signs and dates it, and keeps the signed copy in the company files. **Do not commit the signed copy to git.** Sign before the first vendor purchase (target 18 Jan 2027, decision 4). Re-sign when the decision changes, before each new country, and after the advocate's review.

---

## Risk acceptance: third-party data vendor and logged-out public sources

**Company:** Nucleus Cloud Limited (trading as Jenga Labs), company number PVT-AJUX26XK
**Product:** Plansy
**Decision owner:** [name], [title]
**Reference:** RA-[number]   **Version:** [1]

### 1. The decision

I have decided that Plansy will:

1. Buy places, ratings and Google Maps review data from a paid third-party data vendor ([vendor name]), as a one-off fill of about [10,000] Nairobi venues and a monthly refresh, at a cost of about [USD 75] once and [USD 15] a month.
2. Show vendor review excerpts in [Kenya]: ☐ during the closed beta only (the product decision of 29 Nov 2026) ☐ not at all. Excerpts are off and deleted at public launch; showing them after launch needs a new decision and a new signature.
3. Read public web pages, ticketing pages, venue websites and public Instagram and Facebook business pages, logged out, directly or through a vendor, for a curated list of about [300–500] business accounts.

alongside lawful sources: Overture Maps, OpenStreetMap, venue claims, partner feeds and our own reviews.

### 2. The risks I have been told about

I have read `docs/product/08`, `docs/product/16`, `docs/product/12` section 3 and `docs/legal/dpia/03`. I understand that:

| # | Risk | I understand that |
| --- | --- | --- |
| 1 | **Google's terms** | The vendor gets this data by scraping Google Maps, which Google's terms forbid. Buying it does not make it licensed. Google has sued a scraping company (SerpApi, Dec 2025). If we hold a Google Maps Platform account, Google may suspend it. |
| 2 | **Copyright in review text** | Each review's text belongs to its author. Showing excerpts may infringe copyright. |
| 3 | **Meta's and other sites' terms** | Automated collection is forbidden by Meta's terms and many sites' terms. US rulings in favour of logged-out collection are not binding in Kenya. |
| 4 | **Computer Misuse and Cybercrimes Act 2018 (as amended 2025)** | Unauthorised access is an offence. Our protection is that we never log in or get around blocks. |
| 5 | **Data protection** | Reviewers' and promoters' personal data is protected by the Kenya Data Protection Act 2019. We strip it on import, but a failure could lead to complaints and ODPC orders. |
| 6 | **Takedown, platform and store action** | Google, Meta, a reviewer, a venue or a ticketer may demand removal, sue, block our access, or ask Apple or Google Play to remove the app. |
| 7 | **Vendor risk** | The vendor may change prices, stop, or be shut down; data quality is not guaranteed. |
| 8 | **Trust** | If users think copied reviews are ours, trust in Plansy suffers. |
| 9 | **Later markets** | In the EU and UK the risk is higher (database right, GDPR); there we will use partner feeds only and switch review text off. |

### 3. The limits I require (these do not change)

- We never build our own scraper that gets around bot protection, captchas, logins or rate limits, and never collect logged in.
- We store facts and links, credit every source, and never blend vendor ratings into Plansy ratings.
- We strip reviewer names, photos and IDs on import.
- Excerpts: at most 300 characters, at most 5 per place, labelled, linked to the original, switchable per market, off and deleted at public launch in Kenya.
- Every source can be purged in one step within 24 hours, without breaking the app.
- Takedowns within 24 hours; source opt-outs honoured forever.
- No Google Maps Platform key while vendor Google data is in use [unless I decide otherwise in writing].
- Scraping infrastructure is separate from our official Meta app and WhatsApp number.

### 4. What would make me stop

I will switch off the vendor or the source within 24 hours if any of these happen: a legal notice from Google, Meta or the vendor's source; an ODPC complaint about this data; an app store warning; the advocate advises it; or [other].

### 5. Advice taken

☐ Advocate's review received on [date], reference [ ]. Summary of advice: [ ]
☐ I am signing before the advocate's review and will re-sign after it.

### 6. Signature

I accept these risks for the company, knowing the information above.

Signed: ______________________   Name: [ ]   Title: [ ]   Date: [ ]

Witness (optional): ______________________   Name: [ ]   Date: [ ]

### 7. Review

| Date | Change | Signed |
| --- | --- | --- |
| | | |
