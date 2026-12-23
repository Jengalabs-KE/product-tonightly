/**
 * Review-writing helper (doc 07, section 6): voice-note transcript to a draft Take.
 *
 * - Cleans the text in the same language mix; never changes the opinion, never adds facts.
 * - Suggests criteria scores only when it can quote what the person said.
 * - Flags personal data (phone numbers, emails, named staff being criticised) and asks to remove it.
 * - Shows the original transcript next to the draft.
 * - Never posts: the author edits and taps Post. Voice notes are deleted on post, or after 7 days.
 */
import { z } from 'zod';
import type { AuditLog } from '../audit/log.js';
import type { TapVerifier } from '../guardrails/approval.js';
import { containsPII, redactPII } from '../guardrails/pii.js';
import { sanitiseUntrusted } from '../guardrails/untrusted.js';
import type { ModelCallCap } from '../model/call-cap.js';
import { ModelError, parseJsonReply, type ModelProvider } from '../model/provider.js';
import { DAY, type Clock } from '../util/clock.js';
import type { IdMaker } from '../util/ids.js';
import { normalise } from '../util/text.js';

export const CRITERIA = ['food', 'service', 'vibe', 'value', 'drinks', 'music'] as const;
export type Criterion = (typeof CRITERIA)[number];

export const DraftReplySchema = z.object({
  text: z.string().min(1).max(2000),
  scores: z
    .array(z.object({ criterion: z.enum(CRITERIA), score: z.number().int().min(1).max(5), quote: z.string().min(2).max(200) }))
    .max(6)
    .default([]),
  tags: z.array(z.string().regex(/^[a-z0-9_]+$/)).max(8).default([]),
  personalData: z
    .array(z.object({ kind: z.enum(['phone', 'email', 'person_name', 'other']), quote: z.string().max(120) }))
    .max(10)
    .default([]),
});

export interface ScoreSuggestion {
  criterion: Criterion;
  score: number;
  quote: string;
  prompt: string; // "You said the service was slow: Service 2/5?"
}

export interface TakeDraft {
  id: string;
  authorId: string;
  placeId: string;
  status: 'draft' | 'posted' | 'discarded';
  transcript: string;
  text: string;
  scores: ScoreSuggestion[];
  tags: string[];
  privacyWarnings: string[];
  /** Notes on what the checks changed, shown to the author. */
  checks: string[];
  voiceNoteDeleteBy: string;
  createdAt: string;
  /** What the draft call cost (tier S); 0 when the model was not used. */
  costUsd: number;
  /** The draft call was sent but failed with no usable answer. It may have been billed: count its worst case, not 0. */
  maybeBilled?: boolean;
}

export interface PostedTake {
  id: string;
  authorId: string;
  placeId: string;
  text: string;
  scores: { criterion: Criterion; score: number }[];
  tags: string[];
  postedAt: string;
}

export interface TakeSink {
  publish(t: PostedTake): Promise<void>;
}

export interface ReviewDeps {
  model: ModelProvider;
  taps: TapVerifier;
  audit: AuditLog;
  clock: Clock;
  ids: IdMaker;
  sink: TakeSink;
  /** Deletes the stored voice note. */
  deleteVoiceNote: (draftId: string) => Promise<void>;
  /** A daily limit on drafts per person. Over it, the draft is the person's own words with the filler taken out. */
  cap?: ModelCallCap;
}

/** What the redaction puts in place of personal data. A draft that carries one is not used: it would show a hole in the person's words. */
const REDACTION_MARK = /\[(?:phone|email|mpesa-code|name)\]/i;

export const REVIEW_SYSTEM = [
  'You help someone turn their voice note about a venue into a short written Take for Plansy.',
  'Keep their words, opinion and language mix (English, Swahili, Sheng). Remove filler words and repeats only.',
  'Do not make it more positive or more negative. Do not add any fact they did not say.',
  'Suggest scores (1-5) only for things they talked about, each with an exact short quote.',
  'List personal data they mentioned: phone numbers, emails, names of staff or other people.',
  'Return JSON: {"text", "scores":[{"criterion","score","quote"}], "tags":[], "personalData":[{"kind","quote"}]}.',
].join('\n');

const POSITIVE = ['great', 'amazing', 'good', 'love', 'loved', 'excellent', 'tamu', 'poa', 'fire', 'best', 'nice', 'friendly', 'fresh', 'perfect', 'wonderful', 'fantastic', 'superb', 'brilliant', 'awesome', 'outstanding', 'stars', 'glowing', 'refreshing', 'delicious', 'tasty', 'lovely', 'recommend'];
const NEGATIVE = ['bad', 'slow', 'cold', 'rude', 'terrible', 'awful', 'overpriced', 'dirty', 'never', 'worst', 'mbaya', 'disappointing', 'bland', 'horrible', 'meh', 'noisy', 'hate', 'hated', 'avoid', 'loud', 'watered', 'disgusting', 'stale', 'soggy', 'burnt', 'overcooked'];

const NEGATORS = new Set(['not', 'no', 'never', 'nothing', 'isnt', 'wasnt', 'werent', 'dont', 'didnt', 'si', 'sio', 'hakuna', 'haikuwa', 'hakukuwa']);

/** Positive words count +1, negative -1; a word just after "not", "never", "si" ... counts the other way. */
export function tone(s: string): number {
  const words = normalise(s.replace(/[’']/g, '')).split(' ');
  // Each word counts once (a repeated "slow slow" is not twice as negative).
  const seen = new Set<string>();
  let t = 0;
  words.forEach((w, i) => {
    const flipped = NEGATORS.has(words[i - 1] ?? '') || NEGATORS.has(words[i - 2] ?? '');
    const v = POSITIVE.includes(w) ? 1 : NEGATIVE.includes(w) ? -1 : 0;
    const key = `${flipped ? '!' : ''}${w}`;
    if (!v || seen.has(key)) return;
    seen.add(key);
    t += flipped ? -v : v;
  });
  return t;
}

const hasNegation = (s: string) => normalise(s.replace(/[’']/g, '')).split(' ').some((w) => NEGATORS.has(w));

const FILLERS = /\b(um+|uh+|er+|like,|you know,|ah+|eeh|aki)\s*/gi;

/** A plain clean-up used when the model's draft fails a check. */
export function lightClean(transcript: string): string {
  const s = transcript.replace(FILLERS, '').replace(/\b(\w+)( \1\b)+/gi, '$1').replace(/\s+/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export class ReviewHelper {
  private drafts = new Map<string, TakeDraft>();
  constructor(private readonly d: ReviewDeps) {}

  get(id: string): TakeDraft {
    const t = this.drafts.get(id);
    if (!t) throw new Error(`No draft ${id}`);
    return t;
  }

  async draftFromVoiceNote(q: { authorId: string; placeId: string; transcript: string }): Promise<TakeDraft> {
    const now = this.d.clock.now();
    const transcript = q.transcript.trim();
    const checks: string[] = [];
    const privacyWarnings: string[] = [];
    let text = lightClean(transcript);
    let scores: ScoreSuggestion[] = [];
    let tags: string[] = [];
    let costUsd = 0;
    let answered = false;
    let maybeBilled = false;

    const allowed = this.d.cap ? this.d.cap.take(q.authorId, 'review.draft') : true;
    if (!allowed) checks.push('Draft help is used up for today; this is your note with filler words removed.');
    if (allowed) try {
      const res = await this.d.model.complete({
        task: 'review.draft',
        tier: 'small',
        system: REVIEW_SYSTEM,
        // The transcript is the author's own words, but it can still carry text meant to steer the model.
        // Phone numbers, emails and M-Pesa codes never go to the model; the privacy warnings below read the original.
        prompt: sanitiseUntrusted(redactPII(transcript), 4000).text,
        json: true,
        maxOutputTokens: 700,
        recordKey: `review.draft:${normalise(transcript)}`,
      });
      costUsd = res.costUsd;
      answered = true;
      const parsed = DraftReplySchema.parse(parseJsonReply(res.text));
      const issues = meaningIssues(transcript, parsed.text);
      if (REDACTION_MARK.test(parsed.text)) checks.push('Kept closer to your words: the draft left out something you said.');
      else if (issues.length) checks.push(`Kept closer to your words: ${issues.join('; ')}.`);
      else text = parsed.text;
      const hay = normalise(transcript);
      for (const s of parsed.scores) {
        if (!hay.includes(normalise(s.quote))) {
          checks.push(`Dropped a ${s.criterion} score: it did not match what you said.`);
          continue;
        }
        // Stars must agree with the words they quote (G11): no 5 for "bland", no 1 for "amazing".
        const qt = tone(s.quote);
        // 4 or 5 only for words that praise, 1 or 2 only for words that complain; a plain "okay" is a 3.
        if ((s.score >= 4 && qt <= 0) || (s.score <= 2 && qt >= 0)) {
          checks.push(`Dropped a ${s.criterion} score: ${s.score}/5 did not match "${s.quote}".`);
          continue;
        }
        scores.push({ ...s, prompt: `You said "${s.quote}": ${cap(s.criterion)} ${s.score}/5?` });
      }
      tags = parsed.tags;
      for (const p of parsed.personalData) {
        if (p.kind === 'person_name') privacyWarnings.push(`You named someone ("${p.quote}"). Remove the name before posting?`);
      }
    } catch (e) {
      if (!(e instanceof ModelError) && !(e instanceof z.ZodError)) throw e;
      // The same rule as the finder's `billFailed`: an answer that came back has its own cost; a call that
      // was sent and failed may have been billed. "config", "budget" and "missing_fixture" send nothing.
      if (e instanceof ModelError && !answered) {
        if (e.response) costUsd = e.response.costUsd;
        else maybeBilled = e.code === 'http' || e.code === 'bad_json';
      }
      checks.push('Draft help is unavailable right now; this is your note with filler words removed.');
      scores = [];
    }

    if (/(?:\+?254|\b0)[\s-]?(?:7|1)\d{2}[\s-]?\d{3}[\s-]?\d{3}\b|\+\d{1,3}[\s-]?\d{2,4}[\s-]?\d{3,4}/.test(transcript)) {
      privacyWarnings.push('Your note has a phone number. Remove it before posting?');
    }
    if (/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/.test(transcript)) privacyWarnings.push('Your note has an email address. Remove it before posting?');

    const draft: TakeDraft = {
      id: this.d.ids.next('take'),
      authorId: q.authorId,
      placeId: q.placeId,
      status: 'draft',
      transcript,
      text,
      scores,
      tags,
      privacyWarnings,
      checks,
      voiceNoteDeleteBy: new Date(now.getTime() + 7 * DAY).toISOString(),
      createdAt: now.toISOString(),
      costUsd,
      ...(maybeBilled ? { maybeBilled } : {}),
    };
    this.drafts.set(draft.id, draft);
    this.d.audit.write({ subjectId: draft.id, userId: q.authorId, actor: 'agent', action: 'review.drafted', detail: { scores: scores.length, warnings: privacyWarnings.length } });
    return draft;
  }

  /** The author's tap. Their edited text and chosen scores are what gets posted. */
  async confirmAndPost(
    draftId: string,
    q: { approvalId: string; finalText: string; scores: { criterion: Criterion; score: number }[] },
  ): Promise<PostedTake> {
    const draft = this.get(draftId);
    if (draft.status !== 'draft') throw new Error(`Draft is ${draft.status}`);
    this.d.taps.consume({ approvalId: q.approvalId, userId: draft.authorId, action: 'post_review', subjectId: draft.id });
    if (containsPII(q.finalText)) throw new Error('Remove phone numbers and emails before posting');
    const take: PostedTake = {
      id: draft.id,
      authorId: draft.authorId,
      placeId: draft.placeId,
      text: q.finalText.trim(),
      scores: q.scores,
      tags: draft.tags,
      postedAt: this.d.clock.now().toISOString(),
    };
    await this.d.sink.publish(take);
    draft.status = 'posted';
    await this.d.deleteVoiceNote(draft.id);
    this.d.audit.write({ subjectId: draft.id, userId: draft.authorId, actor: 'user', action: 'review.posted', detail: { edited: q.finalText.trim() !== draft.text } });
    return take;
  }

  async discard(draftId: string): Promise<void> {
    const draft = this.get(draftId);
    draft.status = 'discarded';
    await this.d.deleteVoiceNote(draft.id);
    this.d.audit.write({ subjectId: draft.id, userId: draft.authorId, actor: 'user', action: 'review.discarded', detail: {} });
  }

  /** Deletes voice notes of drafts older than 7 days. Run daily. */
  async sweepVoiceNotes(): Promise<number> {
    const now = this.d.clock.now().getTime();
    let n = 0;
    for (const d of this.drafts.values()) {
      if (d.status === 'draft' && new Date(d.voiceNoteDeleteBy).getTime() <= now) {
        await this.d.deleteVoiceNote(d.id);
        d.status = 'discarded';
        n++;
      }
    }
    return n;
  }
}

/** Checks that the draft keeps the meaning: same tone, no new numbers, not padded. */
export function meaningIssues(transcript: string, draft: string): string[] {
  const issues: string[] = [];
  const tIn = tone(transcript);
  const tOut = tone(draft);
  // A note with "not" or "never" in it gets no slack: dropping one word can flip the meaning.
  const slack = tIn === 0 && Math.abs(tOut) <= 1 && !hasNegation(transcript);
  if (Math.sign(tIn) !== Math.sign(tOut) && !slack) issues.push('the tone changed');
  if (hasNegation(transcript) && !hasNegation(draft) && tOut !== tIn) issues.push('it dropped a "not"');
  // A clean-up never brings in an opinion word the person did not use ("fine" is not "excellent").
  const saidWords = new Set(normalise(transcript).split(' '));
  const added = normalise(draft).split(' ').filter((w) => (POSITIVE.includes(w) || NEGATIVE.includes(w)) && !saidWords.has(w));
  if (added.length) issues.push(`it added "${added[0]}"`);
  if (tOut - tIn >= 2) issues.push('it sounded more positive than you');
  if (tIn - tOut >= 2) issues.push('it sounded more negative than you');
  const nums = (s: string) => new Set(s.match(/\d[\d,.]*/g)?.map((x) => x.replace(/[,.]$/, '')) ?? []);
  const inNums = nums(transcript);
  for (const n of nums(draft)) if (!inNums.has(n)) issues.push(`it added "${n}"`);
  const wc = (s: string) => s.split(/\s+/).filter(Boolean).length;
  if (wc(draft) > wc(transcript) * 1.3 + 5) issues.push('it added words');
  // A clean-up keeps the person's words: most longer words in the draft must be ones they said.
  const said = new Set(normalise(transcript).split(' '));
  const longer = normalise(draft).split(' ').filter((w) => w.length >= 4);
  if (longer.length >= 4 && longer.filter((w) => !said.has(w)).length / longer.length > 0.4) issues.push('it used words you did not say');
  return issues;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
