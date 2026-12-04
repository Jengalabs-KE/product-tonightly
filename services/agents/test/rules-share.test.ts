import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuditLog } from '../src/audit/log.js';
import { Finder } from '../src/finder/router.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';
import { EVAL_NOW } from '../eval/cases.js';
import { REPORT_FILE, SHARE_LANGS, SpyModel, outsideCalls, reportMarkdown, runRulesShare, uniqueAsks, type RulesShare } from '../eval/suites/rules-share.js';

const REPORT_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', 'eval', 'reports', REPORT_FILE);

describe('rules share (pbp09)', () => {
  let share: RulesShare;
  let fetchCalls = 0;
  let socketCalls = 0;

  afterEach(() => vi.restoreAllMocks());

  it('runs every distinct Ask in the eval sets through the rules, with a spy on the model and the network', async () => {
    // Anything that tries to reach the network is counted, then refused.
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      fetchCalls++;
      return Promise.reject(new Error('network call in a rules-only run'));
    });
    vi.spyOn(net.Socket.prototype, 'connect').mockImplementation(() => {
      socketCalls++;
      throw new Error('socket opened in a rules-only run');
    });
    share = await runRulesShare();

    expect(share.unique).toBeGreaterThanOrEqual(200);
    expect(share.results).toHaveLength(share.unique);
    // The spies: no model call, no outside tool call, no fetch, no socket.
    expect(share.modelCalls).toBe(0);
    expect(share.outsideCalls).toBe(0);
    expect(fetchCalls).toBe(0);
    expect(socketCalls).toBe(0);
    // Every Ask was read by the rules, or answered before any reading. None by a model or a saved model parse.
    expect(share.parsedBy.model ?? 0).toBe(0);
    expect(share.parsedBy.cache ?? 0).toBe(0);
    expect((share.parsedBy.rules ?? 0) + (share.parsedBy.none ?? 0)).toBe(share.unique);
    expect(share.results.every((r) => r.kind !== 'rate_limited')).toBe(true);
  });

  it('the spy does catch a model call when the model route is used (control)', async () => {
    const clock = new ManualClock(EVAL_NOW);
    const ids = new CounterIds();
    const tools = createMockTools(clock, ids);
    const model = new SpyModel();
    const finder = new Finder({ model, tools, clock, ids, audit: new AuditLog(clock) });
    const user: UserContext = { userId: 'u_control', city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false };
    await finder.ask(user, 'biryani in Parklands tonight', { rulesOnly: true });
    expect(model.calls).toBe(0);
    expect(outsideCalls(tools)).toBe(0);
    // Without rulesOnly the finder calls the model for an Ask the rules are not sure of ("romantic" has
    // no reading), and the spy sees it. An Ask the rules are sure of never reaches it (pbp74).
    await finder.ask(user, 'pizza in Kileleshwa');
    expect(model.calls).toBe(0);
    await finder.ask(user, 'romantic pizza in Kileleshwa');
    expect(model.calls).toBe(1);
    expect(model.seen[0]?.task).toBe('finder.classify');
  });

  it('gives a share for English, Swahili and Sheng, and the 20 commonest misses', () => {
    for (const l of ['en', 'sw', 'sheng'] as const) expect(share.byLang[l].total, l).toBeGreaterThan(0);
    const sum = SHARE_LANGS.reduce((s, l) => s + share.byLang[l].total, 0);
    expect(sum).toBe(share.unique);
    expect(share.overall.right).toBeLessThanOrEqual(share.overall.total);
    const md = reportMarkdown(share);
    for (const name of ['English', 'Swahili', 'Sheng']) expect(md).toContain(`| ${name} |`);
    // The 20 commonest misses are listed; when the Asks show fewer than 20 kinds, every kind is listed.
    expect(md).toMatch(/commonest misses/);
    expect(md.split('\n').filter((l) => /^\| \d+ \| /.test(l))).toHaveLength(Math.min(20, share.misses.length));
    expect(share.misses.length).toBeGreaterThan(0);
    // The misses are sorted, commonest first.
    for (let i = 1; i < share.misses.length; i++) expect(share.misses[i - 1]!.count).toBeGreaterThanOrEqual(share.misses[i]!.count);
  });

  it('counts each Ask once', () => {
    const { asks, listed } = uniqueAsks();
    expect(new Set(asks.map((a) => a.text)).size).toBe(asks.length);
    expect(listed).toBeGreaterThan(asks.length);
  });

  it('the committed report is the one this code makes (RULES_SHARE_WRITE=1 rewrites it)', () => {
    const md = reportMarkdown(share);
    if (process.env.RULES_SHARE_WRITE === '1') writeFileSync(REPORT_PATH, md);
    expect(existsSync(REPORT_PATH), `run RULES_SHARE_WRITE=1 to write ${REPORT_FILE}`).toBe(true);
    expect(readFileSync(REPORT_PATH, 'utf8')).toBe(md);
  });
});
