/**
 * The three free hosts for the bake-off (plan/19 rows 1.10, 1.11 and 1.13).
 *
 * Each host is run on its own: no fallback between hosts, so a report is about one model. The names
 * match the live fallback chain (task ps111): keys `GROQ_API_KEY`, `CEREBRAS_API_KEY`, `GEMINI_API_KEY`;
 * models `TILLY_GROQ_MODEL`, `TILLY_CEREBRAS_MODEL`, `TILLY_GEMINI_MODEL`; and the names used in
 * `TILLY_BOOKING_HOSTS` are `groq`, `cerebras` and `gemini`. A host with no key or no model is
 * "not run", never a fail.
 *
 * Pacing numbers (requests a minute). Checked against the hosts' own pages on 8 Dec 2026:
 * - Groq free plan, openai/gpt-oss-120b: 30 a minute, 1,000 a day, 8,000 tokens a minute, 200,000 tokens a day.
 *   The token limit comes first, so the default is 15 a minute, not 30.
 * - Cerebras free trial ($5 of credits, expire after 30 days; no permanent free tier): gpt-oss-120b 5 a minute.
 * - Gemini: the free numbers are in the AI Studio sign-in page, not a public page. Not checked: 5 a minute is a
 *   conservative default, marked as such.
 * Change any of them with `TILLY_BAKEOFF_<HOST>_RPM`, for example `TILLY_BAKEOFF_GROQ_RPM=10`.
 */

export type HostId = 'groq' | 'cerebras' | 'gemini';
export const HOST_IDS: HostId[] = ['groq', 'cerebras', 'gemini'];

interface HostDef {
  id: HostId;
  label: string;
  baseUrl: string;
  keyVar: string;
  modelVar: string;
  rpmVar: string;
  defaultRpm: number;
  /** Where the default pacing number comes from. */
  rpmSource: string;
}

export const HOSTS: Record<HostId, HostDef> = {
  groq: {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyVar: 'GROQ_API_KEY',
    modelVar: 'TILLY_GROQ_MODEL',
    rpmVar: 'TILLY_BAKEOFF_GROQ_RPM',
    defaultRpm: 15,
    rpmSource: 'checked 8 Dec 2026 on the Groq rate-limits page: free plan allows 30 a minute but only 8,000 tokens a minute, so 15 is used',
  },
  cerebras: {
    id: 'cerebras',
    label: 'Cerebras',
    baseUrl: 'https://api.cerebras.ai/v1',
    keyVar: 'CEREBRAS_API_KEY',
    modelVar: 'TILLY_CEREBRAS_MODEL',
    rpmVar: 'TILLY_BAKEOFF_CEREBRAS_RPM',
    defaultRpm: 5,
    rpmSource: 'checked 8 Dec 2026 on the Cerebras rate-limits page: free trial allows 5 a minute on gpt-oss-120b',
  },
  gemini: {
    id: 'gemini',
    label: 'Gemini (Google AI Studio)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyVar: 'GEMINI_API_KEY',
    modelVar: 'TILLY_GEMINI_MODEL',
    rpmVar: 'TILLY_BAKEOFF_GEMINI_RPM',
    defaultRpm: 5,
    rpmSource: 'conservative default, NOT checked: the free numbers are only on the AI Studio sign-in page',
  },
};

export interface HostPlan {
  id: HostId;
  label: string;
  /** "run" when the host will be called; "not_run" when it is skipped, with the reason. */
  action: 'run' | 'not_run';
  reason?: string;
  baseUrl: string;
  model?: string;
  /** Read from the environment here and nowhere else; never written to a file. */
  apiKey?: string;
  rpm: number;
  rpmSource: string;
}

export interface PlanOptions {
  /** Only these hosts (from TILLY_BAKEOFF_HOSTS). Others are "not run: not selected". */
  only?: HostId[];
}

/** Reads TILLY_BAKEOFF_HOSTS ("groq,gemini"). Unknown names are an error, not a quiet skip. */
export function parseHostList(raw: string | undefined): HostId[] | undefined {
  if (!raw || !raw.trim()) return undefined;
  const out: HostId[] = [];
  for (const part of raw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)) {
    if (!(HOST_IDS as string[]).includes(part)) throw new Error(`Unknown host "${part}" in TILLY_BAKEOFF_HOSTS. Use ${HOST_IDS.join(', ')}.`);
    if (!out.includes(part as HostId)) out.push(part as HostId);
  }
  return out;
}

/** What to run, from the environment. Never calls anything. */
export function planHosts(env: NodeJS.ProcessEnv, opts: PlanOptions = {}): HostPlan[] {
  return HOST_IDS.map((id) => {
    const def = HOSTS[id];
    const key = env[def.keyVar]?.trim();
    const model = env[def.modelVar]?.trim();
    const rpmRaw = env[def.rpmVar]?.trim();
    let rpm = def.defaultRpm;
    let rpmSource = def.rpmSource;
    let rpmBad: string | undefined;
    if (rpmRaw) {
      const n = Number(rpmRaw);
      if (Number.isFinite(n) && n > 0) {
        rpm = n;
        rpmSource = `set by ${def.rpmVar}`;
      } else rpmBad = `${def.rpmVar} must be a number above 0`;
    }
    const base: Omit<HostPlan, 'action' | 'reason'> = { id, label: def.label, baseUrl: def.baseUrl, model: model || undefined, apiKey: key || undefined, rpm, rpmSource };
    if (opts.only && !opts.only.includes(id)) return { ...base, action: 'not_run' as const, reason: 'not selected for this run (TILLY_BAKEOFF_HOSTS)' };
    if (rpmBad) return { ...base, action: 'not_run' as const, reason: rpmBad };
    const missing = [!key ? def.keyVar : '', !model ? def.modelVar : ''].filter(Boolean);
    if (missing.length) return { ...base, action: 'not_run' as const, reason: `${missing.join(' and ')} not set` };
    return { ...base, action: 'run' as const };
  });
}
