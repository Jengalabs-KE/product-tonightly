# Expo push answers (hand-written)

These files are **not recordings**. They are written by hand in the shapes Expo's public documentation
shows for `POST https://exp.host/--/api/v2/push/send` and `POST .../push/getReceipts`
(docs.expo.dev, "Sending notifications with Expo's push API", read 30 Nov 2026). The IDs and tokens are made up.

- `send-mixed.json`: three tickets: ok, `DeviceNotRegistered`, `MessageRateExceeded`.
- `receipts-mixed.json`: three receipts: ok, `DeviceNotRegistered`, `MessageTooBig`.
- `request-error.json`: a request the service refuses as a whole (`errors` instead of `data`).

To swap in real answers: once the founder's Expo project exists and a test build is on a phone, send one
push to that phone with `pnpm --filter @tonightly/notify exec tsx` and the `ExpoPush` class, save the
JSON here, and remove any token from it before committing.
