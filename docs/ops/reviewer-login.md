# Reviewer login: how an app store reviewer signs in

Apple and Google reviewers must be able to sign in to Plansy from anywhere. They cannot receive a Kenyan SMS. So the API has one fixed phone number with one fixed code, for them only. This page says how to switch it on, fill the demo account, hand the details to the stores, and switch it off.

It is off unless you set two settings. Nothing here has been run on staging or production yet. Every step that changes a live system waits for Nilay's yes.

## What the reviewer gets

- They type the fixed number, tap send, and type the fixed code. No SMS is sent.
- They land in a lived-in app: a crew of five made-up friends, three plans (one still being voted on, one locked for tomorrow, one that already happened), eight made-up places, and a handful of friends' reviews.
- The account is an ordinary member. It has no staff role and no venue role.

## The rules it keeps

| Rule | How it is kept |
| --- | --- |
| Off unless set | With both settings empty, the fixed code is just a wrong code. |
| One number only | The code works for exactly the fixed number. Any other number gets a real SMS with a random code, and the fixed code fails for it. |
| The number can never be a real person | It must be in the reserved fixture range `+254 000 ...`, which no phone company holds. The API refuses to start with any other number. |
| Wrong tries are limited like any code | 5 tries per code, a code lasts 5 minutes, 1 new code per 30 seconds and 5 an hour for the number, 15 sign-in attempts an hour for the number, 30 code requests an hour from one address. |
| No privileged account | If the account ever gets a staff role, a venue role, a venue claim or a claimed place, the fixed code is refused for it. |
| One setting alone is a mistake | Setting only the number, or only the code, stops the API from starting. |
| A weak code is refused | Not 123456, not 111111, not any run or repeat. Use six random digits. |

## Switch it on

1. Nilay chooses the number and the code. The number is `+254 000` followed by six digits he picks. The code is six random digits, not a run or a repeat. Write neither in git, in a chat, or in this page.
2. Put both in the host's secret store as `REVIEWER_LOGIN_PHONE` and `REVIEWER_LOGIN_CODE`. The names are listed (with nothing after them) in `apps/api/.env.example`.
3. Restart the API. If it does not start, read the message: it says which setting is wrong.
4. Fill the demo account (next section).
5. Sign in once yourself with the number and code, and look at the crew, the plans and Saved.

To switch it off, empty both settings and restart the API. The account stays; it just has no way in. To change the number or code, set new values and restart. The old values stop working at once.

## Fill the demo account

Run this from the repo folder, with the same settings the API runs with and the database address:

```bash
pnpm --filter @tonightly/api exec tsx scripts/seed-reviewer.ts
```

On staging or production the script stops and asks for `--confirm`. Add it only when Nilay has said yes to writing demo data there.

- **Safe to run twice.** Every row has a fixed ID, so a second run finds the same rows and puts them back as they were, with the dates moved to this week.
- **Use it to reset the demo** after a reviewer has played with it.
- **If a reviewer deleted the account** (Apple asks for in-app deletion, so they may test it), run it again. It makes a new account for the same number and puts the crew, plans and reviews back around it. It will not run while the deletion is still going. Wait, then run it again.
- **It writes nothing if something is wrong.** It runs as one transaction. It refuses if the account holds a staff or venue role.
- **It holds no real name or number.** The five friends are made-up first names with `demo_` handles and no phone or email. The places are called "Demo ...". The reviewer's number comes from the settings, never from the script.

## Decide before you seed production

The reviewers test the same build that real users get, so it normally talks to production. Seeding production has two side effects you should know about:

- The eight "Demo ..." places are live in Nairobi like any place. Real users can find them in search and feeds. Hide them after the stores approve the app, or whenever Nilay says:

  ```sql
  update public.places set listing_status = 'hidden' where source_ids ? 'seed';
  ```

  Running the seed again makes them live again.
- The reviewer is a real member of the production app. Reviews they write are public by default. A moderator can remove them.

If Nilay would rather keep demo data out of production, the stores can be pointed at staging instead. That is his decision.

## What to write in the store review notes

Put this in App Store Connect (App Review Information, Sign-in required) and Google Play Console (App access). Fill in the two values there, not in git.

> Sign in with a phone number. Enter the number below, tap Send code, then enter the code below. No text message is sent for this number.
>
> Number: (the fixed number)
> Code: (the fixed code)
>
> If a code is refused, tap Send code again and enter it once. After a few wrong tries the app asks you to wait; the wait ends within the hour.

## Known limits

- **A fumbling reviewer can lock the number for up to an hour.** The limits are the same as for any number, on purpose. Anyone who knows the number can also trigger them. The review notes ask the reviewer to enter the code once.
- **The code is a shared secret.** Whoever has the number and the code can sign in as the demo account. That account holds only made-up data and the reviewer's own, and the limits stop guessing (at most 15 tries an hour).
- **Rotating the number leaves the old demo account behind.** It keeps its own rows. The new account is made without the `reviewer_demo` handle, because the old one still holds it. If that matters, delete the old account through account deletion.
- **Store rules.** This page covers the sign-in only. The other store-readiness items (the AI notice, report and block, account deletion on the web, privacy labels) are separate.
