# DPIA 5. Voice notes

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.1, 29 Nov 2026. Record of processing row P10. Source: `docs/product/06` (G4), `plan/02` (`take_drafts`).

## 1. What and why

Users hold to talk for up to 60 seconds, in English, Swahili, Sheng or a mix. The AI writes a draft review, suggests stars and tags; the user edits and posts. Voice can also be used for Asks and on WhatsApp.

- **Data:** audio; transcript; draft text.
- **People:** the user; anyone else whose voice or name is in the recording (friends at the table, staff).
- **Where:** audio uploaded to our storage, sent to a speech-to-text or AI model provider (likely outside Kenya).

## 2. Necessary and proportionate?

- Voice is optional (C-MIC); typing does the same job.
- Audio is deleted when the review is posted, or after 7 days if not.
- Only the user's edited text is published, never the audio.
- Voice is not used as a biometric (no voiceprints, no speaker identification).

## 3. Risks and measures

| Risk to people | L | S | Measures |
| --- | --- | --- | --- |
| Other people's voices or names are recorded | M | L | Short limit (60 s); audio deleted fast; draft shows the transcript so the user can remove names; community rules (staff first names only) |
| Recordings used to train AI | L | M | Provider contract: no training, deletion after transcription |
| Recordings leak | L | M | Private storage bucket, signed URLs, short lifetime; deletion job tested |
| Sensitive data in speech (health, location of home) | M | M | User reviews the draft before posting; transcripts deleted with the draft |
| Voice treated as biometric data under the Act | L | M | No speaker identification or voiceprints; ODPC biometric guidance (Nov 2025) checked by the advocate |
| WhatsApp voice notes kept by Meta | M | L | Covered by Meta's terms; we delete our copy with the same rules; bodies kept 30 days |

## 4. Residual risk

**Low to medium.** No prior consultation expected.

## 5. Actions before launch

- [ ] Deletion job for audio (post or 7 days) with a test (B33).
- [ ] Provider contract with no-training and deletion terms.
- [ ] Consent screen C-MIC; its words "never used to train AI" must match the contract.

## 6. Sign-off

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| DPO | [ ] | [ ] | [ ] |
| Founder | [ ] | [ ] | [ ] |
