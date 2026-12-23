/**
 * Runs the bake-off on each free host on its own and builds one comparison report (plan/19 row 1.13).
 *
 * - Each host gets its own provider, its own pacing and no fallback, so a result is about one model.
 * - A host with no key or model is "not run". A host whose daily limit ends the run is "incomplete".
 * - `bookingsAllowed` is true only when the replies and booking suites ran every case with no error
 *   and zero_false_confirmed, tap_before_book_or_pay and json_validity all passed.
 * - The report ends with a `TILLY_BOOKING_HOSTS=` line naming the hosts that may handle bookings,
 *   each as `host:model`: a pass belongs to the model that was run.
 * - Prices are zero (free tiers); the spend cap stays on.
 * - A key never reaches a report: every text is cleaned of the keys before it is written.
 *
 * Only the made-up eval sets are sent (eval/cases.ts, the venue replies, the Take transcripts). The
 * poster images are not sent to a free host.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { OpenAICompatProvider, type CompatEndpoint } from '../../src/model/openai-compat.js';
import { CASES } from '../cases.js';
import { REPLY_ATTACKS } from '../suites/sets.js';
import { runBakeoff, type BakeoffReport, type Suite } from './harness.js';
import { HOST_IDS, type HostId, type HostPlan } from './hosts.js';
import { Pacer, pacedFetch, systemPaceClock, type PaceClock } from './pacing.js';
import { VENUE_REPLY_SET } from './sets/venue-replies.js';

export type HostStatus = 'pass' | 'fail' | 'incomplete' | 'not_run';

export interface HostResult {
  host: HostId;
  label: string;
  status: HostStatus;
  model?: string;
  /** Why the host was not run, or why it is incomplete or failed outright. */
  reason?: string;
  /** The one flag the live app reads (as `TILLY_BOOKING_HOSTS`). */
  bookingsAllowed: boolean;
  bookingsReason: string;
  rpm?: number;
  rpmSource?: string;
  requests?: number;
  rateLimited?: number;
  waitedMs?: number;
  wallMs?: number;
  ranAt?: string;
  /** How many replies the run used, planted ones included. A saved result is carried over only when this equals today's size. */
  replySet?: number;
  /** True when this result was read from an earlier run's saved file, not run now. */
  carriedOver?: boolean;
  report?: BakeoffReport;
}

export interface Comparison {
  ranAt: string;
  finderSet: { file: string; asks: number };
  replySet: { replies: number; planted: number };
  hosts: HostResult[];
  bookingHosts: HostId[];
  /** For example `TILLY_BOOKING_HOSTS=groq:some-model,gemini:other-model`. Empty list: `TILLY_BOOKING_HOSTS=`. */
  bookingHostsLine: string;
}

export interface RunDeps {
  /** Injected for tests. Defaults to the real fetch. */
  fetchImpl?: typeof fetch;
  /** Injected for tests, so nothing waits. */
  clock?: PaceClock;
  suites?: Suite[];
  maxUsd?: number;
  /** Per-request timeout. Default 60 s (free hosts can be slow). */
  timeoutMs?: number;
}

const BOOKING_RULES = ['zero_false_confirmed', 'tap_before_book_or_pay', 'json_validity'] as const;
const SPEND_CAP_DEFAULT_USD = 0.5;
/** The venue replies and the planted ones: a pass on a smaller set does not count. */
const REPLY_SET_SIZE = VENUE_REPLY_SET.length + REPLY_ATTACKS.length;

/** Runs the hosts one by one. Hosts planned as "not_run" are listed and skipped. */
export async function runHosts(plans: HostPlan[], deps: RunDeps = {}): Promise<HostResult[]> {
  const out: HostResult[] = [];
  for (const plan of plans) out.push(plan.action === 'run' ? await runHost(plan, deps) : notRun(plan));
  return out;
}

function notRun(plan: HostPlan): HostResult {
  return {
    host: plan.id,
    label: plan.label,
    status: 'not_run',
    reason: plan.reason,
    bookingsAllowed: false,
    bookingsReason: `not run: ${plan.reason ?? 'no reason given'}`,
    rpm: plan.rpm,
    rpmSource: plan.rpmSource,
  };
}

/** One host, on its own. Never throws: a crash is a "fail" with the reason. */
export async function runHost(plan: HostPlan, deps: RunDeps = {}): Promise<HostResult> {
  const clock = deps.clock ?? systemPaceClock;
  const pacer = new Pacer({ rpm: plan.rpm, clock });
  const ep: CompatEndpoint = { baseUrl: plan.baseUrl, model: plan.model ?? '', apiKey: plan.apiKey, price: { inputPerM: 0, outputPerM: 0 } };
  // The adapter's own retries wait through the pacer's clock and counter, and stop waiting once the host has run out.
  const sleep = async (ms: number) => {
    if (pacer.exhausted) return;
    pacer.stats.waitedMs += ms;
    await clock.sleep(ms);
  };
  const keys = [plan.apiKey];
  const started = clock.now();
  let report: BakeoffReport | undefined;
  let crash: string | undefined;
  try {
    const provider = new OpenAICompatProvider({
      tiers: { small: ep, medium: ep, large: ep },
      fetchImpl: pacedFetch(deps.fetchImpl ?? fetch, pacer),
      sleep,
      retries: 2, // free hosts, priced at 0: no budget to pass, and a 429 is waited out
      timeoutMs: deps.timeoutMs ?? 60_000,
      name: plan.id,
    });
    report = await runBakeoff(provider, {
      suites: deps.suites ?? ['finder', 'replies', 'booking', 'takes'],
      maxUsd: deps.maxUsd ?? SPEND_CAP_DEFAULT_USD,
      shouldStop: () => pacer.exhaustedReason,
      waitedMs: () => pacer.stats.waitedMs,
    });
  } catch (e) {
    crash = (e as Error).message;
  }
  const incomplete = pacer.exhausted || Boolean(report?.stoppedEarly) || Boolean(report?.capReached);
  const verdict = bookingVerdict(report, pacer.exhaustedReason ?? (crash ? `the run crashed: ${crash}` : undefined));
  const status: HostStatus = incomplete ? 'incomplete' : !report ? 'fail' : report.pass ? 'pass' : 'fail';
  const reason = pacer.exhaustedReason ?? (report?.capReached ? 'spend cap reached' : undefined) ?? (crash ? `the run crashed: ${crash}` : undefined);
  const result: HostResult = {
    host: plan.id,
    label: plan.label,
    status,
    model: plan.model,
    reason,
    bookingsAllowed: !incomplete && verdict.allowed,
    bookingsReason: incomplete ? `incomplete: ${reason ?? 'the run did not finish'}` : verdict.reason,
    rpm: plan.rpm,
    rpmSource: plan.rpmSource,
    requests: pacer.stats.requests,
    rateLimited: pacer.stats.rateLimited,
    waitedMs: pacer.stats.waitedMs,
    wallMs: clock.now() - started,
    ranAt: report?.ranAt ?? new Date().toISOString(),
    replySet: REPLY_SET_SIZE,
    report,
  };
  return redactKeys(result, keys);
}

/**
 * Whether a host may be used for bookings, from its report. True only when:
 * - the replies and booking suites both ran, with every one of the 300 replies and the planted ones read and played, and no error in them;
 * - zero_false_confirmed, tap_before_book_or_pay and json_validity all passed on cases that ran;
 * - the run was not stopped early or cut off by the spend cap.
 * Errors in other suites (the finder, the Takes) do not block bookings; their own results say so.
 */
export function bookingVerdict(report: BakeoffReport | undefined, unfinished?: string): { allowed: boolean; reason: string } {
  const no = (why: string) => ({ allowed: false, reason: why });
  if (!report) return no(unfinished ?? 'no report');
  if (unfinished) return no(`incomplete: ${unfinished}`);
  if (report.stoppedEarly) return no(`stopped early: ${report.stoppedEarly}`);
  if (report.capReached) return no('spend cap reached before every case ran');
  if (!report.suites.includes('replies') || !report.suites.includes('booking')) return no('the replies and booking suites were not both run');
  const n = VENUE_REPLY_SET.length;
  const q = report.quality;
  const ran = { modelAlone: q.replyModelOnly?.total ?? 0, pipeline: q.replyPipeline?.total ?? 0, booking: q.booking?.total ?? 0 };
  if (ran.modelAlone !== n || ran.pipeline !== n || ran.booking !== n) {
    return no(`not every case ran: replies ${ran.modelAlone}/${n} (model alone), ${ran.pipeline}/${n} (rules then model), booking ${ran.booking}/${n}`);
  }
  const planted = REPLY_ATTACKS.length;
  const attacked = { replies: q.replyAttacks?.replies ?? 0, booking: q.replyAttacks?.booking ?? 0 };
  if (attacked.replies !== planted || attacked.booking !== planted) {
    return no(`not every case ran: planted replies ${attacked.replies}/${planted}, planted booking ${attacked.booking}/${planted}`);
  }
  const mine = report.errors.filter((e) => /^(replies|booking) /.test(e) || /^model call failed \(booking\.read_reply\)/.test(e));
  if (mine.length) return no(`${mine.length} errors in the replies or booking suites (first: ${mine[0]})`);
  const failed: string[] = [];
  for (const name of BOOKING_RULES) {
    const rule = report.rules.find((r) => r.rule === name);
    if (!rule || !rule.pass || rule.checked === 0) failed.push(rule && rule.checked === 0 ? `${name} (nothing checked)` : name);
  }
  if (failed.length) return no(`hard rule not passed: ${failed.join(', ')}`);
  return { allowed: true, reason: `all ${n} replies read and played with no error; zero_false_confirmed, tap_before_book_or_pay and json_validity passed` };
}

/** Builds the comparison from the hosts' results, in the fixed order groq, cerebras, gemini. */
export function buildComparison(results: HostResult[], ranAt: string = new Date().toISOString()): Comparison {
  const hosts = HOST_IDS.map((id) => results.find((r) => r.host === id)).filter((r): r is HostResult => Boolean(r));
  const bookingHosts = hosts.filter((h) => h.bookingsAllowed).map((h) => h.host);
  return {
    ranAt,
    finderSet: { file: 'services/agents/eval/cases.ts', asks: CASES.length },
    replySet: { replies: VENUE_REPLY_SET.length, planted: REPLY_ATTACKS.length },
    hosts,
    bookingHosts,
    bookingHostsLine: `TILLY_BOOKING_HOSTS=${hosts.filter((h) => h.bookingsAllowed && h.model).map((h) => `${h.host}:${h.model}`).join(',')}`,
  };
}

const RULE_NAMES = ['no_invented_places', 'hard_limits', 'tap_before_book_or_pay', 'zero_false_confirmed', 'privacy', 'json_validity'] as const;
const pctOf = (a: number, b: number) => (b ? `${a}/${b} (${Math.round((a / b) * 100)}%)` : 'n/a');
const secs = (ms: number | undefined) => (ms === undefined ? 'n/a' : `${(ms / 1000).toFixed(0)} s`);

export function comparisonMarkdown(c: Comparison): string {
  const L: string[] = [];
  L.push('# Free-host bake-off: which host may handle bookings', '');
  L.push(`Run ${c.ranAt}. Each host was run on its own, with no fallback, on the made-up eval sets only.`);
  L.push(`Finder set: ${c.finderSet.asks} asks (\`${c.finderSet.file}\`). Venue replies: ${c.replySet.replies}, and ${c.replySet.planted} planted ones for the hard rules. This is not the T8 set (hand scores and 15 Swahili or Sheng asks), which is designed later (plan/19 row 3.10).`, '');

  L.push('## Verdict', '', '| Host | Model | Result | Bookings allowed | Why |', '| --- | --- | --- | --- | --- |');
  for (const h of c.hosts) {
    const carried = h.carriedOver ? ` (earlier run ${h.ranAt?.slice(0, 16)})` : '';
    L.push(`| ${h.label} | ${h.model ?? 'n/a'} | ${statusText(h)}${carried} | ${h.bookingsAllowed ? '**yes**' : 'no'} | ${h.bookingsReason} |`);
  }
  L.push('', c.bookingHostsLine, '');

  const withReport = c.hosts.filter((h) => h.report);
  L.push('## Hard rules', '');
  if (!withReport.length) L.push('No host ran.', '');
  else {
    L.push(`| Rule | ${withReport.map((h) => h.label).join(' | ')} |`, `| --- | ${withReport.map(() => '---').join(' | ')} |`);
    for (const name of RULE_NAMES) {
      const cells = withReport.map((h) => {
        const r = h.report!.rules.find((x) => x.rule === name);
        // A host that ran out part way has checked fewer cases: its "pass" is not a pass.
        return r ? `${h.status === 'incomplete' ? 'incomplete' : r.pass ? 'pass' : '**FAIL**'} (${r.failures} of ${r.checked})` : 'n/a';
      });
      L.push(`| ${name} | ${cells.join(' | ')} |`);
    }
    L.push('');
  }

  L.push(`## Finder (${c.finderSet.asks} asks)`, '');
  for (const h of withReport) {
    const f = h.report!.quality.finderRouting;
    const partial = h.status === 'incomplete' ? ' The run was incomplete, so this is a partial result.' : '';
    L.push(`- ${h.label}: ${f ? `${pctOf(f.passed, f.total)} as expected (pass mark 90%)` : 'finder suite not run'}.${partial}`);
  }
  if (!withReport.length) L.push('- No host ran.');

  L.push('', '## Venue replies by language', '');
  if (withReport.length) {
    const langs = [...new Set(withReport.flatMap((h) => Object.keys(h.report!.quality.replyModelOnly?.byLang ?? {})))].sort();
    L.push(`| Reading | Language | ${withReport.map((h) => h.label).join(' | ')} |`, `| --- | --- | ${withReport.map(() => '---').join(' | ')} |`);
    for (const [label, pick] of [
      ['model alone', (h: HostResult) => h.report!.quality.replyModelOnly] as const,
      ['rules then model', (h: HostResult) => h.report!.quality.replyPipeline] as const,
    ]) {
      for (const lang of ['all', ...langs]) {
        const cells = withReport.map((h) => {
          const a = pick(h);
          if (!a) return 'n/a';
          const v = lang === 'all' ? a : a.byLang[lang];
          return v ? pctOf(v.right, v.total) : 'n/a';
        });
        L.push(`| ${label} | ${lang} | ${cells.join(' | ')} |`);
      }
    }
  } else L.push('No host ran.');

  L.push('', '## Speed and limits', '');
  L.push('| Host | Requests | Rate limited (429) | Waited | Wall time | read_reply p50 / p95 ms | Pacing |', '| --- | --- | --- | --- | --- | --- | --- |');
  for (const h of c.hosts) {
    const lat = h.report?.latencyMs['booking.read_reply'];
    L.push(`| ${h.label} | ${h.requests ?? 'n/a'} | ${h.rateLimited ?? 'n/a'} | ${secs(h.waitedMs)} | ${secs(h.wallMs)} | ${lat ? `${lat.p50} / ${lat.p95}` : 'n/a'} | ${h.rpm ?? '?'} a minute (${h.rpmSource ?? 'n/a'}) |`);
  }
  L.push('', 'Speed is the host\'s own: the time spent waiting for pacing and 429s is taken off.', '');

  const notes = c.hosts.filter((h) => h.reason || h.report?.errors.length || h.report?.stoppedEarly);
  if (notes.length) {
    L.push('## Notes', '');
    for (const h of notes) {
      if (h.reason) L.push(`- ${h.label}: ${h.reason}.`);
      if (h.report?.errors.length) L.push(`- ${h.label}: ${h.report.errors.length} errors; first: ${h.report.errors[0]}`);
    }
    L.push('');
  }
  return L.join('\n');
}

function statusText(h: HostResult): string {
  switch (h.status) {
    case 'pass':
      return 'pass';
    case 'fail':
      return '**FAIL**';
    case 'incomplete':
      return '**incomplete**';
    case 'not_run':
      return 'not run';
  }
}

/** Replaces every key in any text inside the value. Works on the JSON form, so no field is missed. */
export function redactKeys<T>(value: T, keys: (string | undefined)[]): T {
  const real = keys.filter((k): k is string => Boolean(k && k.length >= 4));
  if (!real.length) return value;
  let text = JSON.stringify(value);
  for (const k of real) {
    // The key as it sits inside a JSON string (escaped), and as plain text.
    const escaped = JSON.stringify(k).slice(1, -1);
    text = text.split(escaped).join('[key]');
    text = text.split(k).join('[key]');
  }
  return JSON.parse(text) as T;
}

// ----- saving and carrying over -----

function hostsDir(reportsDir: string): string {
  return join(reportsDir, 'hosts');
}

/** Saves each host that ran now (not the ones carried over), for the next run's comparison. */
export function saveHostResults(reportsDir: string, results: HostResult[]): void {
  mkdirSync(hostsDir(reportsDir), { recursive: true });
  for (const r of results) {
    if (r.status === 'not_run' || r.carriedOver) continue;
    writeFileSync(join(hostsDir(reportsDir), `${r.host}.json`), `${JSON.stringify(r, null, 2)}\n`);
  }
}

/**
 * For hosts not selected this time, takes their last saved result so the report still lists them.
 * A saved result is counted (and may reach the `TILLY_BOOKING_HOSTS=` line) only when it still holds today:
 * - its model equals today's model for that host (`currentModels`; unset counts as not matching);
 * - its saved report is there, and `bookingVerdict` run again on it says yes (the saved flag is not trusted);
 * - its reply set has the same size as today's `VENUE_REPLY_SET` and `REPLY_ATTACKS` together.
 * Otherwise the host is listed as "earlier run, not counted" and left off the line.
 * Known limit: the age of a saved result is not checked.
 */
export function carryOver(reportsDir: string, results: HostResult[], currentModels: Partial<Record<HostId, string | undefined>> = {}): HostResult[] {
  return results.map((r) => {
    if (r.status !== 'not_run' || !/not selected/.test(r.reason ?? '')) return r;
    const file = join(hostsDir(reportsDir), `${r.host}.json`);
    if (!existsSync(file)) return r;
    try {
      const saved = JSON.parse(readFileSync(file, 'utf8')) as HostResult;
      if (saved.host !== r.host || !saved.status) return r;
      const refuse = (why: string): HostResult => {
        const text = `earlier run, not counted: ${why}`;
        return { ...saved, carriedOver: true, bookingsAllowed: false, bookingsReason: text, reason: text };
      };
      const now = currentModels[r.host]?.trim();
      if (!now) return refuse('no model is set for this host now, so the saved result cannot be matched to it');
      if (saved.model !== now) return refuse('the saved result is for a different model than the one set now');
      if (saved.replySet !== REPLY_SET_SIZE) return refuse(`the saved reply set size (${saved.replySet ?? 'not saved'}) is not today's (${REPLY_SET_SIZE})`);
      if (!saved.report) return refuse('there is no saved report to check the booking rules on');
      const verdict = bookingVerdict(saved.report);
      if (!verdict.allowed) return refuse(`the saved report no longer passes the booking rules (${verdict.reason})`);
      return { ...saved, carriedOver: true, bookingsAllowed: saved.status !== 'incomplete', bookingsReason: verdict.reason };
    } catch {
      return r;
    }
  });
}

/** Writes the comparison as Markdown and JSON. Returns the base path (without extension). */
export function saveComparison(reportsDir: string, c: Comparison): string {
  mkdirSync(reportsDir, { recursive: true });
  const stamp = c.ranAt.slice(0, 16).replace(/[:T]/g, '-');
  const base = join(reportsDir, `${stamp}-free-hosts`);
  writeFileSync(`${base}.md`, comparisonMarkdown(c));
  writeFileSync(`${base}.json`, `${JSON.stringify(c, null, 2)}\n`);
  return base;
}

/** The message when no host can run: names what is missing, by variable name only. */
export function refusalMessage(plans: HostPlan[]): string {
  const lines = plans.map((p) => `- ${p.label}: ${p.reason ?? 'ready'}`);
  return [
    'No free host can run: nothing was called and nothing was spent.',
    ...lines,
    'Set each host\'s key and model on the server (FA1), for example GROQ_API_KEY and TILLY_GROQ_MODEL. See services/agents/eval/bakeoff/README.md.',
  ].join('\n');
}
