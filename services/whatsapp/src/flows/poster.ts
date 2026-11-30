import { createHash, randomUUID } from 'node:crypto';
import { memberRefFor, type PhoneHash } from '../privacy/hash.js';
import { redact } from '../privacy/redact.js';
import { copy, NOTICE_VERSIONS } from '../templates/copy.js';
import { localDay } from '../util/clock.js';
import type { FlowContext } from './context.js';
import { encodePayload } from './payloads.js';
import type { Intent } from './scope-guard.js';

/**
 * Forwarded posters (docs/product/17, "Poster-to-event"). The first time someone sends one,
 * we ask whether we may use posters they send; the image waits (24 hours at most) for the
 * answer. With a yes, the image is fetched from Meta, checked, saved, and sent to the
 * discovery queue as a candidate event. We never read groups, Status or Channels: only what
 * people send to our number.
 */
export const POSTER_RULES = {
  maxBytes: 5 * 1024 * 1024,
  perPersonPerDay: 10,
} as const;

type PosterIntent = Extract<Intent, { kind: 'poster' }>;

export async function handlePoster(ctx: FlowContext, who: PhoneHash, intent: PosterIntent, forwarded: boolean, replyTo: string): Promise<void> {
  const now = ctx.clock.now();
  const say = (body: string) => ctx.sender.send(who, { type: 'text', body }, { purpose: 'poster_reply', replyTo, idempotencyKey: `reply:${replyTo}:poster` });
  const dayKey = `${who}:${localDay(now, ctx.cfg.timeZone)}`;
  const count = ctx.posterCounts.get(dayKey) ?? 0;
  if (count >= POSTER_RULES.perPersonPerDay) {
    await say(copy.posterRateLimited);
    return;
  }
  ctx.posterCounts.set(dayKey, count + 1);

  const pending = {
    who,
    mediaId: intent.mediaId,
    mimeType: intent.mimeType,
    ...(intent.sha256 ? { sha256: intent.sha256 } : {}),
    // Phone numbers come out before the caption is kept, even for the 24 hours it waits for a yes.
    ...(intent.caption ? { caption: redact(intent.caption).slice(0, 1000) } : {}),
    forwarded,
    receivedAt: now,
  };
  if (!ctx.consent.has(who, 'poster_use')) {
    const alreadyAsked = ctx.pendingPosters.has(who);
    ctx.pendingPosters.add(pending);
    if (!alreadyAsked) {
      await ctx.sender.send(
        who,
        {
          type: 'buttons',
          body: copy.posterAsk,
          buttons: [
            { id: encodePayload({ action: 'poster', answer: 'yes' }), title: 'Yes, use it' },
            { id: encodePayload({ action: 'poster', answer: 'no' }), title: 'No' },
          ],
        },
        { purpose: 'poster_consent', replyTo, idempotencyKey: `reply:${replyTo}:poster_consent` },
      );
    }
    return;
  }
  const ok = await ingest(ctx, pending);
  await say(ok === 'ok' || ok === 'duplicate' ? copy.posterThanks : ok === 'too_big' ? copy.posterTooBig : copy.posterWrongType);
}

export async function handlePosterAnswer(ctx: FlowContext, who: PhoneHash, answer: 'yes' | 'no', replyTo: string): Promise<void> {
  const now = ctx.clock.now();
  const say = (body: string) => ctx.sender.send(who, { type: 'text', body }, { purpose: 'poster_reply', replyTo, idempotencyKey: `reply:${replyTo}:poster_answer` });
  const waiting = ctx.pendingPosters.take(who);
  if (answer === 'no') {
    ctx.consent.record({ subject: who, kind: 'poster_use', granted: false, source: 'whatsapp_reply', noticeVersion: NOTICE_VERSIONS.poster, at: now });
    await say(copy.posterDeclined);
    return;
  }
  ctx.consent.record({ subject: who, kind: 'poster_use', granted: true, source: 'whatsapp_reply', noticeVersion: NOTICE_VERSIONS.poster, at: now });
  if (!waiting.length) {
    await say(copy.posterExpired);
    return;
  }
  let any = false;
  for (const p of waiting) {
    const r = await ingest(ctx, p);
    any = any || r === 'ok' || r === 'duplicate';
  }
  await say(any ? copy.posterThanks : copy.posterWrongType);
}

type IngestResult = 'ok' | 'duplicate' | 'too_big' | 'bad_media' | 'queue_refused';

async function ingest(ctx: FlowContext, p: { who: PhoneHash; mediaId: string; mimeType: string; sha256?: string; caption?: string; forwarded: boolean; receivedAt: Date }): Promise<IngestResult> {
  const meta = await ctx.graph.request({ method: 'GET', path: p.mediaId });
  const info = meta.json as { url?: string; mime_type?: string; file_size?: number; sha256?: string } | null;
  if (meta.status !== 200 || !info?.url) {
    ctx.logger.warn('poster.media_lookup_failed', { status: meta.status });
    return 'bad_media';
  }
  if ((info.file_size ?? 0) > POSTER_RULES.maxBytes) return 'too_big';
  const file = await ctx.graph.download(info.url);
  if (file.status !== 200 || file.bytes.length === 0) return 'bad_media';
  if (file.bytes.length > POSTER_RULES.maxBytes) return 'too_big';
  const mimeType = file.contentType ?? info.mime_type ?? p.mimeType;
  if (!/^image\/(jpeg|png|webp)$/.test(mimeType) || !looksLikeImage(file.bytes)) return 'bad_media';

  const hex = createHash('sha256').update(file.bytes).digest('hex');
  const b64 = Buffer.from(hex, 'hex').toString('base64');
  const expected = info.sha256 ?? p.sha256;
  if (expected && expected !== hex && expected !== b64) {
    ctx.logger.warn('poster.hash_mismatch', { mediaId: p.mediaId });
    return 'bad_media';
  }
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const storageKey = `posters/${hex}.${ext}`;
  if (await ctx.media.get(storageKey)) return 'duplicate';
  await ctx.media.put(storageKey, file.bytes, mimeType, ctx.clock.now(), p.who);

  const consent = ctx.consent.latest(p.who, 'poster_use');
  const res = await ctx.discovery.submitPoster({
    candidateId: `poster_${randomUUID()}`,
    kind: 'poster',
    source: 'whatsapp_forward',
    media: { storageKey, sha256: hex, mimeType, bytes: file.bytes.length },
    ...(p.caption ? { caption: redact(p.caption).slice(0, 1000) } : {}),
    receivedAt: p.receivedAt,
    submitterRef: memberRefFor(p.who),
    consent: { kind: 'poster_use', noticeVersion: consent?.noticeVersion ?? NOTICE_VERSIONS.poster, at: consent?.at ?? ctx.clock.now() },
    forwarded: p.forwarded,
  });
  if (!res.accepted) {
    await ctx.media.delete(storageKey);
    ctx.logger.warn('poster.queue_refused', { reason: res.reason });
    return 'queue_refused';
  }
  ctx.logger.info('poster.queued', { queueId: res.queueId, bytes: file.bytes.length });
  return 'ok';
}

/** Checks the file starts like a JPEG, PNG or WebP, whatever the content type says. */
function looksLikeImage(b: Buffer): boolean {
  if (b.length < 12) return false;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return true;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return true;
  return b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP';
}
