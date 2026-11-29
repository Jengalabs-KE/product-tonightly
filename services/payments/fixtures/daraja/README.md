# Daraja sandbox fixtures

These files are the HTTP responses and callback bodies the Daraja adapter is tested against. The tests never reach the network.

**Where they came from.** No sandbox login exists yet (B23 needs the founder's Daraja portal login for live sandbox runs). So these are written by hand in the shapes the public Daraja documentation shows for: OAuth token, STK Push request, STK Push callback, STK Push status query, and Transaction Reversal request and result. Every value is made up: the shortcode, the phone number (`254700000001`), the receipt codes and the request IDs are not real.

**What to do when the login exists.** Run each flow once in the sandbox, save the real responses here under the same file names (with phone numbers replaced by `254700000001`), and run `npm test`. Any difference in shape breaks a test, which is the point. Check the result codes in `src/daraja/result-codes.ts` against the current documentation at the same time (rule D7).

Files:

| File | What it is |
| --- | --- |
| `oauth-token.json` | Access token response |
| `stk-push-accepted.json` | STK Push accepted for processing |
| `stk-push-bad-request.json` | STK Push refused (bad phone number) |
| `callback-success.json` | Payment callback, paid (has Amount, receipt, Balance with no value, PhoneNumber) |
| `callback-cancelled.json` | 1032, cancelled by the user |
| `callback-insufficient.json` | 1, not enough balance |
| `callback-wrong-pin.json` | 2001, wrong PIN |
| `callback-unreachable.json` | 1037, phone could not be reached |
| `callback-expired.json` | 1019, prompt expired |
| `callback-in-progress.json` | 1001, another payment in progress on the phone |
| `callback-push-error.json` | 1025, push could not be sent |
| `query-pending.json` | Status query while still processing (500.001.1001) |
| `query-success.json` | Status query, paid (no receipt code in a query) |
| `query-cancelled.json` | Status query, cancelled |
| `reversal-accepted.json` | Reversal request accepted |
| `reversal-result-success.json` | Reversal result, done |
| `reversal-result-failed.json` | Reversal result, refused |
