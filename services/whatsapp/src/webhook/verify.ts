import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Meta calls GET /webhook once when the webhook is set up:
 *   ?hub.mode=subscribe&hub.verify_token=<ours>&hub.challenge=<number>
 * We echo the challenge only if the token matches.
 */
export function verifySubscription(
  query: URLSearchParams,
  verifyToken: string,
): { ok: true; challenge: string } | { ok: false } {
  const mode = query.get('hub.mode');
  const token = query.get('hub.verify_token') ?? '';
  const challenge = query.get('hub.challenge');
  if (mode !== 'subscribe' || challenge === null) return { ok: false };
  if (!safeEqual(token, verifyToken)) return { ok: false };
  return { ok: true, challenge };
}

/**
 * Every POST carries X-Hub-Signature-256: "sha256=<hex HMAC of the raw body with the app secret>".
 * The check must run on the exact raw bytes, before JSON parsing.
 */
export function signBody(rawBody: string | Buffer, appSecret: string): string {
  return 'sha256=' + createHmac('sha256', appSecret).update(rawBody).digest('hex');
}

export function verifySignature(rawBody: string | Buffer, header: string | undefined, appSecret: string): boolean {
  if (!header || !header.startsWith('sha256=')) return false;
  return safeEqual(header, signBody(rawBody, appSecret));
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}
