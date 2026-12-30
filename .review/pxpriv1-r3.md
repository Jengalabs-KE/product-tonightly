# pxpriv1, round 3: check of the second repair of the privacy pages

Reviewed commit: 0ca8a45f29e5156e3fcf14d12ae375444ae85a33, against 37168d7c1 and `origin/main` at 31dbdfcc9.

The repository is public. An open privacy fault is written here with page and severity only. The owner has the detail in the closing message of this check.

## In short

- The major of round 2 is closed by its own trigger: no choice on the website's `/takedown` promises 24 hours any more where `/privacy` says once a month.
- The new words there bring one smaller fault of the same kind. It is one sentence to add. What main says in that place is further off.
- Minors 1, 2, 5 and 6 of round 2 are closed. Minors 3 and 4 have their rows.
- Nothing else changed. The merge of main is exactly what git makes by itself.

Blockers: 0

Majors: 1 open, in the new words. 0 of round 2 left open.

1. **major, website `/takedown` (`apps/site/src/pages/takedown/index.astro:40`).** The time named for one kind of request leaves out a case that `/privacy` names, so the two pages do not agree in that case. Smallest fix: one more sentence there, with the words that `/privacy` already uses. Tried: with the sentence added, the website's tests stay green (58 of 58). Main too: no, the sentence is new. Main names a much shorter time in that place, which is further from `/privacy`.
   - `docs/ops/SITE-FORM-DELETION.md`, step 1, already asks a person to do the part that is missing. If the owner says that this is really done each month, the new sentence is true as it stands, and `/privacy` can promise more than it does now.

Minors: 5

1. **minor, `apps/site/src/pages/privacy/app.astro:163`, `apps/web/app/(consumer)/privacy/page.tsx:26`.** "For a short time, what you typed before you sign in." After 30 minutes the page no longer uses what was typed, but it does not delete it. It goes when the person closes the tab, pastes something else, saves, or signs out. Smallest fix: "and, until you close the tab, what you typed before you sign in". By reading (`apps/web/app/(consumer)/save-link/SaveLink.tsx:18-35`). The words are new, and round 2 asked for them. What the page does is on main too.
2. **minor, `/takedown-policy`, website `:46` and web app `:44`.** "We confirm we got your notice: at once (automatic), with a reference number." I found nothing in the repository that does this: no automatic answer and no such number. The page is marked as a draft. The author's table says "yes" here. Smallest fix: take the row out until it is so. By reading. Main too.
3. **minor, `/community-rules`, website `:52` and web app `:50`.** "We hide the photo at once and decide within 24 hours" is followed on the public page by our own note that it is not live yet. The author's table says "yes" here. Smallest fix: say only what happens today, and take our note out. By reading. Main too.
4. **minor, web app, venue claim: `ClaimFlow.tsx:361`, `:363`, `:460`, `:466`, `:479`; `VenueHome.tsx:106`.** Six sentences say that our team checks a claim "usually within 1 working day". They are not in the author's table. No page says otherwise. Whether it is done is for the owner. Fix: none in the words, if it is so. By reading. Main too.
5. **minor, website `/takedown:43` and `:61`.** `/privacy` sends people to "Something else" for a copy or a correction of their details too. For those no time is named now. Main named 24 hours for everything. The author says so under "Known limits", so it was not dropped without a word. Fix: the owner chooses a time. By reading. Main too: no.

Also seen, not counted: `/takedown` does not say that the removal request itself is kept for a time. `/privacy` does, and the form links to it. Main too.

## 1. Round 2, each by its own trigger

| Item | State | How I know |
| --- | --- | --- |
| major 1, `/takedown` | closed | built both ways and read. Each choice has its own time, beside the form and after sending. See the new major above |
| minor 1, "With live answers off," | closed | the bullet starts with it. Test red on the old page |
| minor 2, web summary | closed | both things are there, with the same facts as the full notice. Test red on the old page |
| minor 3, words under an answer | row | the row is right. The held piece does change `topic.ts` |
| minor 4, words of the permission | row | the row is right |
| minor 5, typed before sign-in | closed | both pages name it. See minor 1 above on "short time" |
| minor 6, the company that carries our email | closed | the row is in "Who else gets your data" |
| the two unclear words | closed | "the suggestion", twice |

## 2. Every sentence that names a time for deleting or answering

My own search was over all pages and parts of both apps, and over words that the server sends to them.

| Where | Agrees with `/privacy`? | Is it so today? |
| --- | --- | --- |
| website `/takedown`, listings and pages we read: 24 hours | yes | a person does it |
| website `/takedown`, one kind of request | **no, in one case: the major** | see the major |
| website `/takedown`, details from other forms: once a month | yes, no longest time is named | a person does it |
| website `/takedown`, the build with our own database | yes, neither names a time | yes |
| both `/delete-account`: 14 days, forms once a month | yes | yes. The other build has its row (#6) |
| both `/delete-account`, `/privacy/app`, web `/privacy`, `/me/privacy`: account 7 and 14 days, and what stays | yes | not looked at again: rounds 1 and 2 did |
| home page, waitlist, venue and organiser forms: "at any time" | yes, no time is named | yes |
| `/thanks`, shown with scripts off | yes, no time is named | yes |
| `/support`, `/terms`: 5 working days | not named there | a person does it |
| both `/takedown-policy`: 24 hours, 3 working days, 7 years | yes | the first line of its table: **no, minor 2** |
| both `/community-rules`: a photo within 24 hours | not named there | **no, and the page says so: minor 3** |
| both albums: a person looks within 24 hours | not named there | a person does it |
| `/sources`, place data, venue help, "Not your place?": 24 hours | yes | a person does it |
| venue claim: 1 working day | not named there | a person does it: minor 4 |
| plan link: own words 30 days, a report 3 years, "delete it, any time" | yes | yes |
| plan link, "What Plansy keeps about you": gone at once, and what stays | yes, no time but the 3 years | yes |

The author's table leaves out the venue claim, the page behind a plan link and `/thanks`. Only the first names a time that is not elsewhere.

## 3. Changed words and promises

- All changed words are in the author's list. I compared the list with the change itself.
- Made untrue by a change: the major above, in one case. I found no other.
- Dropped: 24 hours for the requests that are not about a listing. That was the repair, and the author names what has no time now (minor 5).
- New promise: "we stop within 24 hours" for a page we read. The words after sending said the same before.
- "With live answers off," makes one bullet narrower. The next bullet covers the rest.

## 4. Did anything else change?

- The repair: five pages, two test files, eight rows, the hand-over and the report of round 2. No server file.
- The merge of main has the same content as the merge that git makes alone. Main has not moved since.
- The eight rows are right. I opened the places they name.

## 5. Tests

- New tests: red without their change, page by page. For the web summary each of the five new lines fails on the old page.
- Older tests: none is weaker. Two older lines now hold a longer sentence.
- The web app's `/delete-account` is held by the test that compares it with the website's page.
- The test that compares the times reads only one of the two sentences in that part of `/privacy`. That is why it did not find the major.

Tests: pass

```
website, all                                  # tests 58   # pass 58   # fail 0
website, the major's fix tried                # tests 58   # pass 58   # fail 0
website, types and lint                       0 errors, 0 warnings, 0 hints. Lint clean
web app: privacy, settings, terms, takedown
  policy, saved link, browser keys            Test Files  16 passed (16)   Tests  77 passed (77)
web app, pages the same as the website's      Test Files  1 passed (1)     Tests  8 passed (8)

red wanted
website, old pages                            # tests 25   # pass 22   # fail 3
website, only /takedown old                   # tests 25   # pass 24   # fail 1
website, only /delete-account old             # tests 25   # pass 24   # fail 1
website, only /privacy/app old                # tests 25   # pass 23   # fail 2
web app, old pages, privacy                   Tests  1 failed (of 5)
web app, old pages, same as the website's     Tests  2 failed (of 8)
```

The web app's tests did not load on my first try, because the shared packages were not built yet. After the build they ran.

Not checked:

- The statements of the pages one by one: rounds 1 and 2 did.
- The rest of the web app's tests, its types, its lint and its size check. The api, the agents and the phone app. No file there changed, or the author ran them.
- `/takedown` in a browser. I read the built pages.
- Whether a person really does what the pages promise, and whether the words are enough in law.

For the owner:

- Are the monthly deletions done, all of step 1 in `docs/ops/SITE-FORM-DELETION.md`?
- Is a claim looked at within 1 working day?

Verdict: may it land: **yes**. In every place it is nearer to what is done than main. Add the one sentence of the major in the same landing if you can, or next. It needs no new round: the fix was tried.

## Ready rows for `docs/OPEN-ITEMS.md`

The rows the author wrote are right and can stay.

```
| pxpriv1 check, r3, major 1 | website `/takedown` | The time for one kind of request leaves out a case that `/privacy` names. The owner has the detail. One sentence. | major |
| pxpriv1 check, r3, minor 1 | website `/privacy/app`; web app `/privacy`; `apps/web/app/(consumer)/save-link/SaveLink.tsx:18` | "For a short time" is not kept to by the page: after 30 minutes the typed words are not used, but they stay until the tab is closed. Say "until you close the tab", or delete them. | minor |
| pxpriv1 check, r3, minor 2 (main too) | website and web app `/takedown-policy`; docs/legal/05-takedown-policy.md | The page promises an automatic answer with a reference number. Nothing in the repository sends one. Take the row out until it is so. | before the public launch |
| pxpriv1 check, r3, minor 3 (main too) | website and web app `/community-rules` | Our own note "not live yet" stands on a public page beside a promise on photos. Say only what happens today. | before the public launch |
| pxpriv1 check, r3, minor 4 (main too) | `apps/web/app/(venue)/_components/claim/ClaimFlow.tsx`; `VenueHome.tsx:106` | Six sentences say that a claim is checked "usually within 1 working day". Is that so? | owner's choice |
| pxpriv1 check, r3, minor 5 | website `/takedown`, "Something else" | No time is named for a copy or a correction of one's details. Choose one, and put it on `/privacy` too. | owner's choice |
```
