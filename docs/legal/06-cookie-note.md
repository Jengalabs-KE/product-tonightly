# 06. Cookie note

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.2, 8 Dec 2026 (contact email filled in).

Kenya's Act has no cookie-specific section. The consent and notice rules (ss.25, 29, 30, 32) apply to anything that reads or stores data on a person's device, and the ODPC's 2026 Guidance Notes for Data Protection Policies include a "Cookies Policy" section (`00` G2). Our plan: **only strictly necessary cookies at MVP**, so no banner is needed in Kenya; a consent banner appears the day we add anything else, and always in the EU and UK (`18`).

---

## Plansy cookie note

**Last updated:** [date]. **Version:** [CK-1].

Cookies are small files a website puts on your device. Plansy's website and web app use as few as possible.

### Cookies we use

| Name | What it does | Type | How long |
| --- | --- | --- | --- |
| `tn_session` | Keeps you signed in | Strictly necessary | Until you sign out, or 30 days |
| `tn_csrf` | Stops other sites sending fake requests in your name | Strictly necessary (security) | Session |
| `tn_guest` | Remembers your guest place in a plan you joined from a link, without an account | Strictly necessary | 30 days after the plan |
| `pl_u18` | Only if you turned on "I'm under 18": keeps 18+ and 21+ places out of the pages you see | Strictly necessary (you asked for it) | Until you turn it off or sign out, or 60 days |
| `tn_prefs` | Remembers your language and light or dark mode | Functional (you set it) | 12 months |

Similar tech: the web app keeps your unsent drafts in your browser's local storage. It stays on your device and is never sent to us until you post.

### What we do not use

- No advertising cookies.
- No cross-site tracking.
- No outside analytics tools. We count page use on our own servers, without cookies, using pseudonymous IDs.

### Your choices

Strictly necessary cookies cannot be turned off, because the site would not work. You can delete all cookies in your browser settings; you will be signed out.

If we ever add analytics or other non-essential cookies, we will ask first with a clear Yes and No, and list them here.

Questions: support@nucleus.business.

---

## Notes for the build team (not part of the note)

- Any new cookie, local-storage key, SDK or pixel on the web needs an entry here first, and a consent banner if it is not strictly necessary.
- The landing site (B05) must follow this note. If it adds a hosted analytics tool (decision 14 option b), the banner becomes mandatory.
- Mobile apps: same rule for SDKs that collect device identifiers. App store privacy labels are drafted from `08`.
