# DPIA 2. Contact matching

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.1, 29 Nov 2026. Record of processing row P8.

## 1. What and why

"Invite from contacts" shows which of a user's contacts already use Tonightly, so they can add them to a plan.

- **Data:** phone numbers in the user's address book.
- **People:** the user, and their contacts, most of whom **never agreed** and may not use Tonightly.
- **How:** on the phone, each number is normalised (+254 format) and turned into a one-way hash with a secret key that rotates [every 90 days]. Only hashes leave the phone. The server compares them with hashes of users' own numbers. Matches are stored as user-to-user links. **Unmatched hashes are discarded in the same request** and never written to disk or logs.

## 2. Necessary and proportionate?

- The feature is optional; "Invite by link" works for everyone.
- No names, emails or other fields leave the phone, only numbers as hashes.
- We never message a contact unless the user picks them and taps Send.
- No "people you may know" built from other users' contact books.

## 3. Risks and measures

| Risk to people | L | S | Measures |
| --- | --- | --- | --- |
| Non-users' numbers are kept without consent | L | M | Hashes only; unmatched discarded at once; test that no unmatched hash is stored or logged (B33) |
| Hashes of phone numbers can be reversed by guessing (numbers are a small space) | M | M | Keyed hash (secret server-side pepper, rotated); rate-limit matching per user and per day; refuse uploads above [2,000] numbers; matching endpoint not public |
| A user learns that someone is on Tonightly who did not want to be found | M | L | Setting "Let people find me by phone number" (default on, can be turned off); matches show only display name and photo |
| Spam invites to contacts | L | M | Invites only on the user's tap; daily cap; WhatsApp invites sent from the user's own phone (share sheet), not our number |
| Breach of match table | L | L | Only user-to-user links; deleted with either account |

## 4. Residual risk

**Low.** No prior consultation expected. The advocate should confirm that keyed hashes of non-users' numbers, discarded within the request, are not "storing" their personal data.

## 5. Actions before launch

- [ ] B12: consent screen C-CON.
- [ ] B09: matching endpoint with rate limits and no logging of payloads.
- [ ] B33: test that unmatched hashes never reach storage or logs.
- [ ] Settings switch "Let people find me by phone number".

## 6. Sign-off

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| DPO | [ ] | [ ] | [ ] |
| Founder | [ ] | [ ] | [ ] |
