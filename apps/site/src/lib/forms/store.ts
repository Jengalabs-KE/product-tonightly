// Where form entries go. One small interface, swappable stores:
//   json     - dev only: posts to the dev server, which appends to apps/site/.data/<table>.json
//   supabase - production: inserts straight into Supabase tables. The public key can only insert
//              (row-level security), never read, so it is safe in the page.
//   none     - no store set up yet: the form says sign-ups open soon and keeps nothing.

import { TABLES, looksLikeBot, makeReferralCode, validate, type FormKind, type Row } from './schema.ts';

export type RawInput = Record<string, unknown>;

export type SubmitResult =
  | { ok: true; referralCode?: string; position?: number; duplicate?: boolean }
  | { ok: false; error: 'rate_limited' | 'busy' | 'invalid' | 'network' | 'not_configured' | 'server'; fieldErrors?: Record<string, string> };

export interface FormStore {
  readonly name: 'json' | 'supabase' | 'none';
  /** Takes the raw form fields (including the spam-guard fields); each store checks them itself. */
  submit(kind: FormKind, input: RawInput): Promise<SubmitResult>;
}

export const DEV_ENDPOINT = '/api/dev/forms/';

export function jsonStore(fetchFn: typeof fetch = fetch): FormStore {
  return {
    name: 'json',
    async submit(kind, input) {
      try {
        const res = await fetchFn(`${DEV_ENDPOINT}${kind}/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(input),
        });
        return (await res.json()) as SubmitResult;
      } catch {
        return { ok: false, error: 'network' };
      }
    },
  };
}

type PgError = { code?: string; message?: string; details?: string };

export function supabaseStore(url: string, anonKey: string, fetchFn: typeof fetch = fetch): FormStore {
  const insert = (table: string, row: Row) =>
    fetchFn(`${url.replace(/\/$/, '')}/rest/v1/${table}`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal', // insert only: we never read rows back
      },
      body: JSON.stringify(row),
    });

  return {
    name: 'supabase',
    async submit(kind, input) {
      // Bots get a quiet "thanks" and nothing is stored.
      if (looksLikeBot(input)) return { ok: true };
      const checked = validate(kind, input);
      if (!checked.ok) return { ok: false, error: 'invalid', fieldErrors: checked.errors };
      const row = checked.row;
      const table = TABLES[kind];
      // Waitlist entries carry a fresh referral code; retry if it happens to be taken.
      for (let attempt = 0; attempt < 3; attempt++) {
        const referralCode = kind === 'waitlist' ? makeReferralCode() : undefined;
        let res: Response;
        try {
          res = await insert(table, referralCode ? { ...row, referral_code: referralCode } : row);
        } catch {
          return { ok: false, error: 'network' };
        }
        if (res.ok) return { ok: true, referralCode };
        const err = (await res.json().catch(() => ({}))) as PgError;
        const text = `${err.message ?? ''} ${err.details ?? ''}`;
        if (/\bbusy\b/.test(text)) return { ok: false, error: 'busy' };
        if (res.status === 429 || /rate_limited/.test(text)) return { ok: false, error: 'rate_limited' };
        if (err.code === '23505' && /referral_code/.test(text)) continue;
        if (err.code === '23505' && /contact/.test(text)) return { ok: true, duplicate: true };
        if (err.code === '23514' || err.code === '22001' || res.status === 400) return { ok: false, error: 'invalid' };
        return { ok: false, error: 'server' };
      }
      return { ok: false, error: 'server' };
    },
  };
}

export const noneStore: FormStore = {
  name: 'none',
  async submit() {
    return { ok: false, error: 'not_configured' };
  },
};

type Env = { PUBLIC_STORE?: string; PUBLIC_SUPABASE_URL?: string; PUBLIC_SUPABASE_ANON_KEY?: string; DEV?: boolean };

/** Picks the store from build settings. See .env.example. */
export function storeName(env: Env): FormStore['name'] {
  const chosen = env.PUBLIC_STORE?.trim();
  if (chosen === 'json' || chosen === 'supabase' || chosen === 'none') return chosen;
  if (env.DEV) return 'json';
  return env.PUBLIC_SUPABASE_URL && env.PUBLIC_SUPABASE_ANON_KEY ? 'supabase' : 'none';
}

export function pickStore(env: Env): FormStore {
  switch (storeName(env)) {
    case 'json':
      return jsonStore();
    case 'supabase':
      return env.PUBLIC_SUPABASE_URL && env.PUBLIC_SUPABASE_ANON_KEY ? supabaseStore(env.PUBLIC_SUPABASE_URL, env.PUBLIC_SUPABASE_ANON_KEY) : noneStore;
    default:
      return noneStore;
  }
}
