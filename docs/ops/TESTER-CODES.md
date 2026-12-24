# Personal invite codes for testers: the switch-over

Today anyone who can open staging signs in with any phone number and no code (DECISIONS #44). Before real friends test, that door must close. After this switch, a person gets in only with their own phone number **and** their own invite code.

**Nothing on this page has been run on staging.** A person runs it, after Nilay's yes. Do not invite real people until the privacy check (`docs/legal/19-tester-privacy-check.md`) is agreed too.

## What changes for people

- A tester types their number, then their invite code (like `ABCDE-23456`). They stay signed in on that phone. If they sign out, the same code lets them back in.
- Everyone signed in without an invite code is signed out for good, on every phone, when the API starts with the switch on. Those sign-ins stay dead even if the switch is turned off later. Those phones also get no more notifications.
- A tester who already had notifications on may lose them at that moment. They come back only when the tester makes a plan, joins one with a code, or turns on "Ask if I got home"; until then they get none.
- The store reviewer's number, Google, Apple and SMS codes do not sign anyone in while this is on.
- The "View as" page and the demo plans script stop working. Demo plans already made stay, and the demo people in them are named "(demo)". The demo reset still works (`docs/ops/DEMO-PLANS.md`).
- **Bookings are on made-up venues only.** A real place can be opened, saved and planned, but its number, site, social pages and ticket links are hidden, and its page says "Booking isn't available in this test. You can still save this and plan it." Maps and rides still work. No setting turns this off while `TESTER_CODES` is on.
- **Still open:** what can be seen with no account (places, reviews), and joining a plan from its link with a first name. A plan link is its own key. If WhatsApp is ever connected, it can also make a guest account for a number with no invite code. That gives no way to sign in to the app.

## Switch over (on the server, from the repository folder)

1. Deploy the version with this page. Migration first, then the API and web, as `deploy.sh` does. Give testers a phone build made from this version: older builds cannot take the longer code.
2. If you want fresh demo plans, run the demo plans script now (`docs/ops/DEMO-PLANS.md`). Also open a real place that has a phone number, and keep its address for step 6.
3. In `infra/staging/.env.staging`, empty the first line and set the second:
   ```
   STAGING_SEED_SIGNIN=
   TESTER_CODES=on
   ```
4. Restart: `bash infra/staging/deploy.sh deploy --apply`. With both on, the API refuses to start and its log says why. It refuses too if a real sender is set up among the settings it is given: the log names the setting to empty. On staging it is given only `SMS_PROVIDER`. A WhatsApp or email key in `.env.staging` reaches nothing, so it sends nothing, but the API doesn't see it either. A clean start does not prove that file is clean: look for yourself. The same step replaces the web container, which throws away the place pages it had kept. It also does not start if it cannot end the old sign-ins (for example, the database is down); Docker then keeps trying.
5. Check the door is shut. Sign in with a made-up number such as `0700 000 001`: the screen must ask for an **invite code**, and `ABCDE-23456` must be refused. A phone that was signed in before the switch must be asked to sign in again.
6. **Check the web kept no old pages.** Open the address you kept in step 2, in a new window. It must say "Booking isn't available in this test" and show no number, no Call and no WhatsApp button, the first time. If it still shows them, replace the web container, then look again:
   ```bash
   docker compose -p plansy-staging --env-file infra/staging/.env.staging -f infra/staging/compose.yaml --project-directory infra/staging up -d --no-deps --force-recreate web
   ```
7. Count the made-up venues that the test treats as real. This only reads, and prints one number:
   ```bash
   docker exec supabase_db_tonightly psql -U postgres -d tonightly_staging -tAc "select count(*) from public.demo_venues d join public.places p on p.id = d.place_id where p.name !~ '\(demo\)$' or exists (select 1 from unnest(array[p.phone, p.whatsapp]) c where btrim(c) <> '' and regexp_replace(c, '[[:space:]()-]', '', 'g') !~ '^\+?2540002[0-9]{5}$') or (btrim(p.website) <> '' and p.website !~* '^https?://([a-z0-9-]+\.)*(example|invalid|test|example\.(com|org|net))(/.*)?$')"
   ```
   It must be 0. A venue counted here shows "Booking isn't available in this test" and nobody can book it, Tilly included. That is safe, but testers cannot use it: give it a number in the reserved range (+254 000 2 and five digits) and a `.example` site, or none.

## Make a code for one tester

Send them the privacy notice first, then ask for their number. Then, on the server:

```bash
dc() { docker compose --env-file infra/staging/.env.staging -f infra/staging/compose.yaml --project-directory infra/staging "$@"; }
dc exec api node apps/api/dist/tester-codes.js make --label "Group A, 1" --ends 2027-01-31
```

It asks for the phone number, then prints the code **once**. Send it to that person privately. The label is only for you: no full names, no numbers. Keep your own list of who is "Group A, 1" outside the repository.

- The code works for that number only, until the end of the last day in Nairobi (90 days ahead at most).
- One live code per number. Lost it? Cancel it and make a new one. They keep their account.
- If the number was already used on staging, the code opens that same account, with whatever name, plans and friends are in it. Through the open door anyone could have made it. The command does not tell you this, so ask the tester to check the name they see after signing in.

A founder can do the same in the admin console, under **Tester codes**, once the console can reach staging (`STAGING.md`, "Staff actions").

## List and cancel

```bash
dc exec api node apps/api/dist/tester-codes.js list
dc exec api node apps/api/dist/tester-codes.js cancel <id from the list>
```

Cancelling signs the person out on every phone at once and stops their notifications. It does not delete their account. When a code reaches its last day the person is signed out too, and their notifications stop within about an hour.

## If something goes wrong

| What the tester sees | What it means | What to do |
| --- | --- | --- |
| "That code isn't right for this number" | A typing slip, or a number other than the one you gave | Check both |
| "Someone else is already using that code" | They were sent another person's code | Make them their own |
| "That code has ended" | Past its last day, or cancelled | Make a new one |
| "Too many tries" | 10 wrong tries in an hour, or 30 in a day, from one internet address (one Wi-Fi counts as one). Or 60 in ten minutes from everyone together | Wait. People already signed in are not affected |

**To go back:** empty `TESTER_CODES` and deploy again. Sign-ins from before the switch do not come back (unless you also restore a backup made before it); testers signed in with a live code stay signed in until it ends. SMS codes are not connected on staging, so nobody new can sign in until one of the two switches is on. Do not turn the open sign-in back on while real people's accounts are there: anyone could then open them by typing their number.
