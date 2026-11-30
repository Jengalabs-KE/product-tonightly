/**
 * Tier STT: speech to text for voice Asks and the Take helper (English, Swahili and mixed speech).
 *
 * The default is an open model (Whisper large-v3-turbo) on a cheap host or our own server
 * (plan/03 section 1a). Every candidate host speaks the same `/audio/transcriptions` shape, so one
 * adapter covers them; the host, model and key are config, never code.
 *
 * Voice notes are personal data: the audio is sent to the host and nowhere else, never logged, and
 * the caller deletes it once it is text (C-MIC: 7 days at most).
 */
import { createHash } from 'node:crypto';
import type { Costed } from '../tools/interfaces.js';
import { LiveToolError } from './web-search.js';

export interface Transcript {
  text: string;
  /** ISO 639-1 code when the host says ("en", "sw"). */
  language?: string;
  seconds: number;
}

export interface SpeechToText {
  readonly name: string;
  transcribe(input: { audio: Uint8Array; mimeType: string; seconds: number; languageHint?: 'en' | 'sw' }): Promise<Costed<Transcript>>;
}

/** The longest note we turn into text (B15: 60 seconds). */
export const MAX_VOICE_SECONDS = 60;

export interface CompatSttOptions {
  /** For example "https://api.groq.com/openai/v1", or our own whisper.cpp server. */
  baseUrl: string;
  apiKey?: string;
  model: string;
  /** US$ per minute of audio (plan/03: about $0.0007). */
  pricePerMinute?: number;
  /** Some hosts bill a minimum per request (Groq: 10 s). */
  minBilledSeconds?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const EXT: Record<string, string> = {
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/mpeg': 'mp3',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/3gpp': '3gp',
};

export function sttCost(seconds: number, pricePerMinute: number, minBilledSeconds = 0): number {
  return (Math.max(seconds, minBilledSeconds) / 60) * pricePerMinute;
}

export class CompatSpeechToText implements SpeechToText {
  readonly name = 'compat-stt';
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly o: CompatSttOptions) {
    if (!o.baseUrl || !o.model) throw new LiveToolError('Speech-to-text needs TILLY_STT_BASE_URL and TILLY_STT_MODEL', false, 'config');
    this.fetchImpl = o.fetchImpl ?? fetch;
  }

  async transcribe(input: { audio: Uint8Array; mimeType: string; seconds: number; languageHint?: 'en' | 'sw' }): Promise<Costed<Transcript>> {
    if (input.seconds > MAX_VOICE_SECONDS + 1) throw new LiveToolError(`Voice notes are ${MAX_VOICE_SECONDS} seconds at most`, false, 'too_big');
    const type = input.mimeType.split(';')[0]!.trim().toLowerCase();
    const ext = EXT[type];
    if (!ext) throw new LiveToolError(`Audio type ${type} is not supported`, false, 'not_allowed');
    const form = new FormData();
    form.append('file', new Blob([input.audio as Uint8Array<ArrayBuffer>], { type }), `note.${ext}`);
    form.append('model', this.o.model);
    form.append('response_format', 'verbose_json');
    form.append('temperature', '0');
    // Mixed English and Swahili is common, so the language is left to the model unless the person chose one.
    if (input.languageHint) form.append('language', input.languageHint);
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.o.baseUrl.replace(/\/$/, '')}/audio/transcriptions`, {
        method: 'POST',
        headers: this.o.apiKey ? { authorization: `Bearer ${this.o.apiKey}` } : {},
        body: form,
        signal: AbortSignal.timeout(this.o.timeoutMs ?? 20_000),
      });
    } catch (e) {
      const timeout = (e as Error).name === 'TimeoutError' || (e as Error).name === 'AbortError';
      throw new LiveToolError(timeout ? 'Speech-to-text timed out' : 'Speech-to-text could not be reached', true, timeout ? 'timeout' : 'network');
    }
    if (res.status === 429) throw new LiveToolError('Speech-to-text is rate limited', true, 'rate_limited');
    if (res.status === 401 || res.status === 403) throw new LiveToolError(`Speech-to-text refused the key (HTTP ${res.status})`, false, 'config');
    if (!res.ok) throw new LiveToolError(`Speech-to-text failed with HTTP ${res.status}`, res.status >= 500, 'http');
    const body = (await res.json()) as { text?: string; language?: string; duration?: number };
    const known = typeof body.duration === 'number' && body.duration > 0;
    const seconds = known ? body.duration! : input.seconds;
    return {
      data: { text: (body.text ?? '').trim().slice(0, 2_000), language: normaliseLanguage(body.language), seconds },
      // With no duration from the host we cannot know what it billed: NaN makes the caller keep its
      // worst-case booking (paid steps and breakers treat a cost that is not a number that way).
      costUsd: known ? sttCost(seconds, this.o.pricePerMinute ?? 0.0007, this.o.minBilledSeconds ?? 0) : Number.NaN,
    };
  }
}

/** Hosts answer "swahili" or "sw"; we keep the two-letter code. */
function normaliseLanguage(l: string | undefined): string | undefined {
  if (!l) return undefined;
  const s = l.toLowerCase();
  if (s === 'swahili' || s === 'sw') return 'sw';
  if (s === 'english' || s === 'en') return 'en';
  return s.slice(0, 8);
}

export function audioKey(audio: Uint8Array): string {
  return createHash('sha256').update(audio).digest('hex');
}

/**
 * Plays back recorded transcripts by the audio's SHA-256, for tests, the evaluation and dev.
 * A note with no recording fails loudly, like the fixture model.
 */
export class FixtureSpeechToText implements SpeechToText {
  readonly name = 'fixture-stt';
  readonly calls: { key: string; seconds: number }[] = [];
  private readonly byKey = new Map<string, Transcript>();

  constructor(recordings: Record<string, Transcript> = {}, private readonly pricePerMinute = 0.0007) {
    for (const [k, v] of Object.entries(recordings)) this.byKey.set(k, v);
  }

  add(audio: Uint8Array, t: Omit<Transcript, 'seconds'> & { seconds?: number }): void {
    this.byKey.set(audioKey(audio), { seconds: 0, ...t });
  }

  async transcribe(input: { audio: Uint8Array; mimeType: string; seconds: number }): Promise<Costed<Transcript>> {
    if (input.seconds > MAX_VOICE_SECONDS + 1) throw new LiveToolError(`Voice notes are ${MAX_VOICE_SECONDS} seconds at most`, false, 'too_big');
    const key = audioKey(input.audio);
    this.calls.push({ key, seconds: input.seconds });
    const t = this.byKey.get(key);
    if (!t) throw new LiveToolError('No recorded transcript for this audio', false, 'not_allowed');
    const seconds = t.seconds || input.seconds;
    return { data: { ...t, seconds }, costUsd: sttCost(seconds, this.pricePerMinute) };
  }
}
