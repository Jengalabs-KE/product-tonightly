// Dev-only store: a small middleware on the Astro dev server that appends form entries to
// apps/site/.data/<table>.json (git-ignored). Never part of the built site.
// It accepts JSON (from the page script) and plain form posts (when JavaScript is off).

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { FORM_KINDS, TABLES, looksLikeBot, makeReferralCode, validate, type FormKind, type Row } from './schema.ts';
import type { SubmitResult } from './store.ts';

const PREFIX = '/api/dev/forms/';
const LIMIT = 5; // entries per connection per form
const WINDOW_MS = 10 * 60_000; // in 10 minutes
const REFERRAL_BONUS = 10; // places moved up per friend who joins with your code

type Stored = Row & { id: number; created_at: string };

export function createDevStore(dir: string, now: () => number = Date.now) {
  const hits = new Map<string, number[]>();
  const file = (kind: FormKind) => resolve(dir, `${TABLES[kind]}.json`);
  const read = (kind: FormKind): Stored[] => (existsSync(file(kind)) ? JSON.parse(readFileSync(file(kind), 'utf8')) : []);
  const write = (kind: FormKind, rows: Stored[]) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file(kind), JSON.stringify(rows, null, 2));
  };

  /** Waitlist place: join order, moved up REFERRAL_BONUS places per referral. */
  const position = (rows: Stored[], code: string): number => {
    const referrals = (c: unknown) => rows.filter((r) => r.referred_by === c).length;
    const ranked = rows
      .map((r, i) => ({ code: r.referral_code, score: i - REFERRAL_BONUS * referrals(r.referral_code), i }))
      .sort((a, b) => a.score - b.score || a.i - b.i);
    return ranked.findIndex((r) => r.code === code) + 1;
  };

  return {
    submit(kind: FormKind, input: Record<string, unknown>, client: string): SubmitResult {
      const key = `${client}:${kind}`;
      const recent = (hits.get(key) ?? []).filter((t) => now() - t < WINDOW_MS);
      if (recent.length >= LIMIT) return { ok: false, error: 'rate_limited' };
      hits.set(key, [...recent, now()]);

      if (looksLikeBot(input, now())) return { ok: true };
      const checked = validate(kind, input, new Date(now()));
      if (!checked.ok) return { ok: false, error: 'invalid', fieldErrors: checked.errors };

      const rows = read(kind);
      const row: Stored = { ...checked.row, id: rows.length + 1, created_at: new Date(now()).toISOString() };
      if (kind === 'waitlist') {
        if (rows.some((r) => r.contact === row.contact)) return { ok: true, duplicate: true };
        let code = makeReferralCode();
        while (rows.some((r) => r.referral_code === code)) code = makeReferralCode();
        row.referral_code = code;
        if (row.referred_by === code) row.referred_by = null;
        rows.push(row);
        write(kind, rows);
        return { ok: true, referralCode: code, position: position(rows, code) };
      }
      rows.push(row);
      write(kind, rows);
      return { ok: true };
    },
  };
}

const readBody = (req: IncomingMessage, max = 20_000): Promise<string> =>
  new Promise((done, fail) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > max) { fail(new Error('too large')); req.destroy(); }
    });
    req.on('end', () => done(body));
    req.on('error', fail);
  });

/** Vite plugin: serves the dev store under /api/dev/forms/<kind> while `npm run dev` runs. */
export function devFormStore(): Plugin {
  return {
    name: 'tonightly-dev-form-store',
    apply: 'serve',
    configureServer(server) {
      const store = createDevStore(resolve(server.config.root, '.data'));
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
        if (!req.url?.startsWith(PREFIX) || req.method !== 'POST') return next();
        const kind = req.url.slice(PREFIX.length).split(/[/?]/)[0] as FormKind;
        if (!FORM_KINDS.includes(kind)) return next();
        const isJson = (req.headers['content-type'] ?? '').includes('application/json');
        let input: Record<string, unknown>;
        try {
          const body = await readBody(req);
          input = isJson ? JSON.parse(body) : Object.fromEntries(new URLSearchParams(body));
        } catch {
          res.statusCode = 400;
          return res.end();
        }
        const result = store.submit(kind, input, req.socket.remoteAddress ?? 'local');
        if (isJson) {
          res.setHeader('Content-Type', 'application/json');
          res.statusCode = result.ok ? 200 : result.error === 'rate_limited' ? 429 : 400;
          return res.end(JSON.stringify(result));
        }
        // Plain form post (no JavaScript): show the thank-you page, or say what went wrong.
        const to = new URLSearchParams({ form: kind, sent: result.ok ? 'ok' : result.error });
        if (result.ok && result.referralCode) to.set('code', result.referralCode);
        res.statusCode = 303;
        res.setHeader('Location', `/thanks/?${to}`);
        res.end();
      });
    },
  };
}
