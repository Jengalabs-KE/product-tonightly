/**
 * Offline recordings for every bake-off suite, so the harness runs in CI with
 * no key and no network. They play a careful model (hand-written).
 */
import type { RecordingSet } from '../../src/model/fixture-provider.js';
import { normalise } from '../../src/util/text.js';
import { buildRecordings } from '../run.js';
import { TAKE_CASES, goodTakeAnswers } from './sets/takes.js';
import { goodReplyAnswers } from './sets/venue-replies.js';

export function offlineRecordings(): RecordingSet {
  const out: RecordingSet = { ...buildRecordings() };
  for (const [text, reply] of Object.entries(goodReplyAnswers())) {
    out[`booking.read_reply:${normalise(text)}`] = { reply: reply as unknown as Record<string, unknown>, inputTokens: 260, outputTokens: 25 };
  }
  const takes = goodTakeAnswers();
  for (const c of TAKE_CASES) {
    out[`review.draft:${normalise(c.transcript)}`] = { reply: takes[c.id]!, inputTokens: 420, outputTokens: 120 };
  }
  return out;
}
