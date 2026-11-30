/**
 * The Take helper (plan/03 section 2): a voice note or typed notes become a draft Take.
 * Speech to text first (tier STT), then the review helper's draft on tier S, with its checks:
 * the opinion is never changed (G11), no facts are added, personal data is flagged, and nothing
 * is posted without the author's tap (posting is the Takes module's, B30).
 *
 * The voice note is deleted as soon as it is text, by the caller's `deleteAudio` (C-MIC: 7 days
 * at most; here it is minutes).
 */
import { CostLedger } from '../guardrails/cost.js';
import type { SpeechToText } from '../live/stt.js';
import type { ReviewHelper, TakeDraft } from './helper.js';

export interface TakeHelpInput {
  authorId: string;
  placeId: string;
  /** Typed notes, or a voice note to turn into text first. */
  text?: string;
  voice?: { audio: Uint8Array; mimeType: string; seconds: number; languageHint?: 'en' | 'sw' };
}

export interface TakeHelpResult {
  draft: TakeDraft;
  /** What was heard, when the note was spoken. */
  heard?: { text: string; language?: string; seconds: number };
  cost: { totalUsd: number; lines: { item: string; usd: number }[] };
}

export class TakeHelper {
  constructor(private readonly d: { stt: SpeechToText; reviews: ReviewHelper }) {}

  async draft(q: TakeHelpInput, deleteAudio?: () => Promise<void>): Promise<TakeHelpResult> {
    const ledger = new CostLedger();
    let transcript = (q.text ?? '').trim();
    let heard: TakeHelpResult['heard'];
    if (q.voice) {
      try {
        const r = await this.d.stt.transcribe(q.voice);
        ledger.add('tool:stt.transcribe', r.costUsd, undefined, 'stt');
        heard = r.data;
        transcript = r.data.text;
      } finally {
        await deleteAudio?.();
      }
    }
    if (!transcript) throw new TakeHelpError('nothing_heard', "I couldn't hear anything in that note. Try again, or type it.");
    if (transcript.length > 4_000) transcript = transcript.slice(0, 4_000);
    const draft = await this.d.reviews.draftFromVoiceNote({ authorId: q.authorId, placeId: q.placeId, transcript });
    if (draft.costUsd > 0) ledger.add('model:review.draft', draft.costUsd, undefined, 'tier_s');
    return { draft, heard, cost: ledger.summary() };
  }
}

export class TakeHelpError extends Error {
  constructor(
    readonly code: 'nothing_heard',
    message: string,
  ) {
    super(message);
    this.name = 'TakeHelpError';
  }
}
