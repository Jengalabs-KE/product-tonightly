# One-time clean-up of older withdrawals

When someone turns a consent off, Plansy deletes what that consent let it keep. Withdrawals made before December 2026 did not delete everything. This command finds what they left and, only when told to, deletes it.

Nothing runs it by itself: no deploy, no timer. Run it once, after the release with migration `consent_order`, and before real users. **Deleting is Nilay's decision.** It cannot be undone.

## 1. List

On the server:

```bash
dc() { docker compose --env-file infra/staging/.env.staging -f infra/staging/compose.yaml --project-directory infra/staging "$@"; }
dc exec api node apps/api/dist/consent-cleanup.js
```

It prints counts per consent, never who. It changes nothing.

## 2. Delete

```bash
dc exec api node apps/api/dist/consent-cleanup.js --delete
```

- Only for people whose **latest** answer is a no. "Not answered yet" is not a no.
- The answer is read again just before each deletion. Someone who has said yes since is left alone.
- WhatsApp numbers and recordings go when the worker has run its queue. A "WhatsApp off" job is tried until it works, and no message goes to the person meanwhile.
- "WhatsApp numbers still on" also counts people who came in by writing to us, where the gateway's latest answer is a yes. That includes people who came in only by a 1:1 plan on WhatsApp. They are found by their account's own number, also when the account is to be deleted, so the command needs the gateway's `WA_PHONE_HASH_PEPPER`; the API container has it when WhatsApp is set up. Without it the command says they were not counted.

## 3. Check

List again a few minutes later. Every count must be 0. If some are not, run step 2 again: it is safe to repeat.
