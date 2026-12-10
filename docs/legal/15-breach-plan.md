# 15. Breach plan

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.2, 8 Dec 2026 (contact email filled in). Act s.43: tell the ODPC within **72 hours** of becoming aware; processors tell us within **48 hours**; tell affected people in reasonable time where there is real risk of harm (`00` K8).

## 1. What counts as a breach

Any loss, theft, leak, unauthorised access, change or destruction of personal data, by accident or on purpose. Examples:

- A database, backup or storage bucket readable by the wrong people.
- A bug that shows one user's private plan answers, allergies or location to another.
- A stolen staff laptop or phone with access to admin tools.
- A processor (host, AI provider, SMS provider, Meta) tells us of a breach on their side.
- Tilly sends a message or booking with someone else's details.
- An admin looks up a user without a reason.

## 2. Roles

| Role | Who | Back-up |
| --- | --- | --- |
| Breach lead (decides, signs the ODPC notice) | Founder | DPO |
| DPO (advises, drafts notices, keeps the log) | [name or firm] | Advocate |
| Tech lead (contain, investigate, fix) | [name] | On-call engineer |
| Comms (users, venues, press) | Founder | [name] |
| Advocate | [firm, phone] | — |

Contact sheet (phones, out-of-hours) is kept in the company files, not in git.

## 3. The first 72 hours

The clock starts when **anyone at Plansy becomes reasonably sure** a breach happened, not when the investigation ends.

| When | Do |
| --- | --- |
| **0–1 h** | Whoever spots it tells the breach lead and tech lead at once (phone, not just chat). Open a breach record (section 6). Note the time we became aware. |
| **1–4 h** | **Contain:** revoke keys, lock accounts, pause agents (`agent_pauses`), take the bucket private, turn off the feature flag. Keep evidence: logs, snapshots. Do not delete anything that shows what happened. |
| **4–24 h** | **Assess:** what data, how many people, sensitive data (allergies, faith, location), is it encrypted, who could have seen it, can it be misused (fraud, stalking, embarrassment)? Rate the risk (section 4). |
| **24–48 h** | Draft the ODPC notice with the DPO. Brief the advocate if risk is medium or high. Prepare the user message. |
| **Before 72 h** | **Notify the ODPC** (unless the risk assessment says no risk to people, and the DPO agrees and records why). If facts are still missing, send what we know and say more will follow. |
| **Without undue delay** | **Tell affected people** where the risk is real. |
| **After** | Fix the cause, test, write the review (section 7). |

## 4. Risk rating

| Rating | Examples | ODPC | Users |
| --- | --- | --- | --- |
| **No real risk** | Encrypted data lost with the key safe; a test record; data seen only by staff with access already, who confirm deletion | Record only; DPO records why not notified | No |
| **Risk** | Names and phone numbers exposed; plan chats exposed | Notify within 72 h | Consider; usually yes |
| **High risk** | Allergies, faith, live location, private plan answers, payment details, or many accounts exposed; data used for fraud or stalking | Notify within 72 h | **Yes**, without undue delay, with what to do |

## 5. What the notices say

**To the ODPC** (through the ODPC's breach form or as it directs [advocate to confirm the channel]):
1. What happened, when, and when we found out.
2. Kinds of personal data and roughly how many people and records.
3. Likely effects on people.
4. What we have done and will do to contain it and reduce harm.
5. Contact: DPO name and details.
6. If late, why.

**To users** (in-app message and SMS or email; plain words):
> On [date] we found that [what happened]. It affected your [data]. [What it means for you.] We have [what we did]. You can [what to do: for example, watch for messages asking for M-Pesa payments]. If you have questions, contact support@nucleus.business. You can also complain to the Office of the Data Protection Commissioner.

**To venues** (if guest data held by them is involved, or their data is involved): same content, by WhatsApp and email.

## 6. Breach record (kept for every incident, even with no notice)

| Field | |
| --- | --- |
| Reference | BR-[year]-[number] |
| Found by, when | |
| Became aware (clock start) | |
| What happened | |
| Data and people affected (counts) | |
| Risk rating and why | |
| Contained when, how | |
| ODPC notified (time, reference) or why not | |
| Users told (time, how many) or why not | |
| Processor involved | |
| Root cause | |
| Fixes and owner | |
| Closed | |

## 7. After the breach

- Review within 2 weeks: what went wrong, what we change.
- Update the DPIA it touches, and this plan.
- Report removals and breaches in the 6-monthly transparency note where appropriate.

## 8. Before launch

- [ ] Every processor contract says "tell us within 48 hours" (or less).
- [ ] Contact sheet filled and tested.
- [ ] A tabletop exercise: "allergy table readable by all users" (by 15 Feb 2027).
- [ ] Agent pause switch tested (`plan/02` `agent_pauses`).
- [ ] Advocate confirms the ODPC notification channel and form.
