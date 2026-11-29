# DPIA 6. Payments, bill split and actions on the user's behalf

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.1, 29 Nov 2026. Record of processing rows P13, P14, P15. Sources: `docs/product/12` s.9, `plan/07` decision 5, standing decisions S1, S2, S6.

## 1. What and why

| Stage | What happens | Data |
| --- | --- | --- |
| **MVP** (assumed decision 5a) | "Square up" is a calculator. It shows who owes whom; each person pays the organiser or venue from their own M-Pesa or card, outside Tonightly. | Amounts, shares, paid/not paid marks |
| **V1** | Deposits and chip-ins by M-Pesa STK Push or card, through a licensed payment partner or Safaricom Daraja on the **venue's own** till or paybill | Payment intents, partner references, status, refunds, **hashed** M-Pesa receipt code |
| Both | Tilly prepares bookings and payments; **the user taps to approve** each one; every step is written to an audit log | Approval rows (what was shown, its hash, time), agent action log |

We never see or store the M-Pesa PIN or card numbers. Card data stays with the partner (PCI DSS).

## 2. Necessary and proportionate?

- MVP holds no payment data beyond amounts.
- V1 stores only what is needed for receipts, refunds and disputes.
- Receipt codes are stored as hashes, so they cannot be reused.
- We do not hold customer money (S2), so we do not keep balances or wallets.

## 3. Risks and measures

| Risk to people | L | S | Measures |
| --- | --- | --- | --- |
| Tilly pays or books without the user meaning to | L | H | Approval gate enforced in code: no payment or booking call without a fresh, unused approval whose details hash matches what was shown (`user_approvals`); tests try every bypass (B39) |
| Financial data leaks | L | H | No PINs, no card data, hashed receipt codes; partner holds payment details |
| Friends see what others owe or paid | M | L | Only plan members see the split; amounts not shown outside the plan |
| Fraud: fake payment requests to personal M-Pesa numbers | M | M | Payments only to verified venue tills or the plan organiser shown by name; events asking for payment to a personal number go to a human (`16`) |
| Double charge, stuck payment, refund lost | M | M | `unknown` is a real state; nightly reconciliation; refunds go back the same way; clear rules before paying |
| Holding money without a licence (regulatory, harms users if we fail) | L by design | H | Money goes straight to the venue or through a licensed partner; National Payment System Act 2011 and the draft 2026 Bill (`00` O2); advocate to confirm |
| Long retention of financial records | — | L | 7 years for payment and audit rows [A]; everything else shorter |

## 4. Residual risk

**Low** at MVP. **Medium** for V1 until the partner is chosen and the advocate confirms the licensing position. Re-do this DPIA before V1 deposits go live.

## 5. Actions

- [ ] B23: sandbox only until a licensed partner and the advocate's yes.
- [ ] B39: security review of the approval gate and webhooks.
- [ ] Partner agreement with PCI DSS and a processing agreement.
- [ ] Advocate: no CBK licence needed for the V1 design? Effect of the NPS Bill 2026?
- [ ] Accountant: retention of financial records (7 years?) and eTIMS.

## 6. Sign-off

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| DPO | [ ] | [ ] | [ ] |
| Founder | [ ] | [ ] | [ ] |
