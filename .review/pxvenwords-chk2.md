# pxvenwords-chk2: are the three majors closed, and is every new sentence true?

Round: 2
Findings: 7
Blockers: 0
Majors: 0
Minors: 7
Tests: pass

Checked: `claude/pxvenwords-fix1-de5y60` at `754d234a9`, against `origin/main` at `9da3f1079`. Main is already inside the branch, so the local merge was a fast-forward. The branch's own merge commit is the same as git's automatic merge, with no hand edits. Nothing was merged on the remote.
Checker: a session that did not write the change. Report only, nothing fixed. The code was read, the tests were run and the website was built. No page was opened in a browser and no database was started.

**Verdict: clean. The three majors are closed.** The repair added two sentences that are not fully true (minors 1 and 2). Both are small.

## The three majors

| Round 1 major | Closed? | What was checked |
| --- | --- | --- |
| 1. Booking requests on WhatsApp were promised | **Yes** | The website and the venue home, WhatsApp card, Bookings tab and booking choice now say they come later. No page still offers them as working, apart from the leftovers in minor 4 and the legal wording that was left alone |
| 2. A claim was offered that cannot be sent | **Yes** | While the terms are a draft, the venue home, both claim intros and the "not on this team" page say "Claims cannot be sent yet, because our venue terms are not final." The sign-in lines and side bar no longer invite a claim. One case is missed (minor 3) |
| 3. The website form promised a code, a badge and editing | **Yes** | The code, the badge step, "we'll contact you" and "yours to edit" are gone. The steps and the thank-you say a person checks, and that editing needs a claim in Plansy |

The words follow the same switch the server uses (`VENUE_TERMS.final`), so in the web app they change when the terms are final. The website does not read it, as the author says.

## Minors

New in the repair:

1. [minor] **Not true for organisers.** `apps/site/src/components/sections/Faq.astro:34`: "Venues and organisers can send us a claim for their listing."
   - Venues can, by the website form. Organisers cannot: that form asks for a venue, and its roles are owner, manager, staff or agency (`apps/site/src/lib/forms/schema.ts:51`). No event claim was found in the website or the apps. The organiser form only adds an event.
   - The old sentence on main is worse ("can claim their listing and fix it themselves"), so landing this is still a gain.
   - Smallest fix: say it of venues only. Organisers can ask for a correction with the removal form.
2. [minor] **"Your choice now" is not true while the terms are a draft.** `ClaimFlow.tsx:318`, the "Booking requests" step: "Your choice now; they come later".
   - The step list shows from the first claim screen, but the question is skipped while the terms are a draft (`ClaimFlow.tsx:146`). It is true once they are final.
   - The same screen says claims cannot be sent yet, so nobody is misled for long.
3. [minor] **A turned-down claimant is told to claim again, with no word that they cannot.** `VenueArea.tsx:160`. The repair edited this sentence but gave the "cannot be sent yet" line only to the sentence below it (`:162`).
   - Few people can see it: it needs an earlier claim that was turned down. The next page does say it. `VenueHome.tsx:118` has the same words, but the line is at the top of that page.

Left over, in what the repair touches:

4. [minor] Three lines still speak of booking requests as if they run now:
   - `DetailsCards.tsx:51`: "Booking requests use the number in the WhatsApp card." It shows today when claims are open. Round 1 missed it too.
   - `BookingCard.tsx:151`: "Requests go to the WhatsApp number ending in ...", under the new "come later" intro. It shows only if requests are already on.
   - `BookingCard.tsx:118`: "Booking requests are on." It can show only after the terms are final. Fix it before then if nothing sends requests yet.
5. [minor] `ForBusiness.astro:14-21`, the home page card: "Claim your page. It's free. Fix your hours and details. Reply to Takes." It does not say this waits for the opening and for a claim in Plansy. The page it links to does. Older words.
6. [minor] The author's hand-over says the place page's "Claim this page" button "sends a request a person checks". Today it sends nothing: it shows that the terms are not final (`PlaceActions.tsx`, `ClaimForm`), and the server refuses (`apps/api/src/modules/listings/routes.ts:172`). The screen is honest. Only the note is wrong.
7. [minor] The tests do not guard every changed line. With the old page components put back, four of the new checks failed, as they should. No test failed for the old booking words in the Bookings intro, or for the old FAQ line by itself.

Round 1 minors 5, 7, 10 and 11 stay open, as the author says. Minors 4, 6, 8 and 9 are closed.

## New sentences, one by one

| New sentence | True today? |
| --- | --- |
| "Claims cannot be sent yet, because our venue terms are not final." | Yes. The server refuses with that reason |
| "If you are already on a venue's team, you can fix your hours and details, and reply to Takes." | Yes for an owner or manager, the only roles a claim gives. A "host" could not, but no code was found that makes one |
| "A claim is free, and will let you fix ... and reply to Takes." | Yes |
| "Booking requests ... come later" (all places) | Yes. No date is given |
| "When they do, Tilly ... will send them to your WhatsApp, and you will reply yes, no or another time." | A plan, and worded as one |
| "This is where the team will see them in one place." | A plan, and worded as one |
| "WhatsApp code or website link" | Yes, documents are closed |
| "Document upload comes later." | Yes |
| "Your choice now; they come later" | Not while the terms are a draft (2) |
| "You said yes to booking requests on WhatsApp. They come later." | Yes. It shows only with final terms |
| "Someone has already claimed ..." with the rest hidden | Yes |
| Website: "A person on our team checks your claim." | Yes. The staff console has the page for it |
| Website: "To edit your page, you will also need to claim it in Plansy. That opens once our venue terms are final." | Yes. The place page's claim does not need WhatsApp to be on, only final terms |
| Website: "We keep it with your claim." | Yes. It is stored sealed, and removed 12 months after last contact, as the privacy page says |
| Website: "Venues and organisers can send us a claim" | Venues yes, organisers no (1) |

No legal wording was changed by the repair, and none is written here.

## Tests

On the local merge:

```
web  vitest "app/(venue)" src/legal   Test Files  23 passed (23)   Tests  156 passed (156)
site pnpm test                        # tests 40   # pass 40   # fail 0
web  tsc --noEmit                     exit 0
web  eslint "app/(venue)"             exit 0
site astro check                      0 errors, 0 warnings, 0 hints
site eslint src tests                 exit 0
site build                            15 page(s) built, exit 0
```

With the page components from before the repair put back, on purpose (five web test files and the site tests):

```
web   Test Files  2 failed | 3 passed (5)   Tests  2 failed | 25 passed (27)
site  # pass 38   # fail 2
```

- Not run: the full suite, the API and database tests (no such code changed), and any browser check.
