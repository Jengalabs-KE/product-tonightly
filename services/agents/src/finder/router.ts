/**
 * The ask-anything finder (doc 17). Routes each request through the cheapest
 * depth that can answer it:
 *
 *   level 1  our database (always first)
 *   level 2  live web: search, read up to 4 pages, extract (needs fewer than 3 good results)
 *   level 3  deep search: live social pull (V1; signed in, phone verified, quota left)
 *
 * It stops as soon as there are enough good results, enforces per-user caps
 * and the company budget breaker, caches answers, sends every new find to the
 * verification queue, and returns a typed answer with sources and freshness.
 */
import { AuditLog } from '../audit/log.js';
import { areaWithNeighbours } from '../fixtures/areas.js';
import { CostLedger } from '../guardrails/cost.js';
import { GroundingLedger } from '../guardrails/grounding.js';
import { checkEvent, checkPlace } from '../guardrails/hard-limits.js';
import { redactPII } from '../guardrails/pii.js';
import { COPY, looksUnsafe, offTopicCopy } from '../guardrails/topic.js';
import { ModelError, type ModelProvider } from '../model/provider.js';
import type { ExtractedPage, SocialPost, Tools } from '../tools/interfaces.js';
import type { HardLimits, Place, SourceLink, TonightEvent, TrustLabel, UserContext } from '../types.js';
import { NAIROBI, hhmm, localDayKey, localParts, startOfLocalDay, type CityTime, type Clock, DAY, HOUR, MINUTE } from '../util/clock.js';
import type { IdMaker } from '../util/ids.js';
import { formatKes, normalise } from '../util/text.js';
import { freshnessLabel, trustLabel, type FinderAnswer, type FinderOption, type OptionAction } from './answer.js';
import { TTL, TtlCache } from './cache.js';
import { classifyKey, classifyRequest } from './classify.js';
import { extractFromText, type ExtractResult, type ExtractedItem } from './extract.js';
import { fmtClock, fmtLocal, priceText, tagLabel } from './format.js';
import { BudgetBreaker, LEVEL_ESTIMATE_USD, MVP_LIMITS, UserQuota, type FinderLimits } from './limits.js';
import { resolveWindow, type StructuredQuery, type Window } from './query.js';

export interface FinderDeps {
  model: ModelProvider;
  tools: Tools;
  clock: Clock;
  ids: IdMaker;
  audit: AuditLog;
  tz?: CityTime;
  limits?: FinderLimits;
  quota?: UserQuota;
  breaker?: BudgetBreaker;
}

/** A "good" result: high confidence, fresh, not unconfirmed, meets every hard limit. */
export const GOOD_CONFIDENCE = 0.8;
const PLACE_FRESH_MS = 30 * DAY;
const EVENT_FRESH_MS = 48 * HOUR;
const LIVE_CONFIDENCE_CAP = 0.79;

interface Candidate {
  option: FinderOption;
  score: number;
  good: boolean;
}

interface LiveFind {
  key: string;
  item: ExtractedItem;
  sources: { url: string; sourceType: ExtractedPage['sourceType']; seenAt: string }[];
  level: 2 | 3;
}

const SOURCE_RELIABILITY: Record<ExtractedPage['sourceType'], number> = {
  venue_site: 0.9,
  ticketing: 0.85,
  listing: 0.6,
  news: 0.6,
  blog: 0.5,
  social: 0.5,
  unknown: 0.3,
};

const SOURCE_LABEL: Record<ExtractedPage['sourceType'], string> = {
  venue_site: 'Venue page',
  ticketing: 'Ticket page',
  listing: 'Listing',
  news: 'News',
  blog: 'Blog',
  social: 'Social post',
  unknown: 'Web page',
};

export class Finder {
  readonly quota: UserQuota;
  readonly breaker: BudgetBreaker;
  readonly limits: FinderLimits;
  private readonly tz: CityTime;
  private readonly classifyCache: TtlCache<StructuredQuery>;
  private readonly answerCache: TtlCache<FinderAnswer>;
  private readonly searchCache: TtlCache<{ title: string; url: string }[]>;
  private readonly extractCache: TtlCache<{ result: ExtractResult; page: { sourceType: ExtractedPage['sourceType'] } }>;

  constructor(private readonly d: FinderDeps) {
    this.tz = d.tz ?? NAIROBI;
    this.limits = d.limits ?? MVP_LIMITS;
    this.quota = d.quota ?? new UserQuota(d.clock, this.tz, this.limits);
    this.breaker = d.breaker ?? new BudgetBreaker(d.clock, this.tz);
    this.classifyCache = new TtlCache(d.clock);
    this.answerCache = new TtlCache(d.clock);
    this.searchCache = new TtlCache(d.clock);
    this.extractCache = new TtlCache(d.clock);
  }

  async ask(user: UserContext, text: string): Promise<FinderAnswer> {
    const { clock, audit, ids } = this.d;
    const requestId = ids.next('req');
    const ledger = new CostLedger();
    const grounding = new GroundingLedger();
    const base = (levelReached: 0 | 1 | 2 | 3, cached = false) => ({ requestId, cost: ledger.summary(), levelReached, cached });

    audit.write({ subjectId: requestId, userId: user.userId, actor: 'user', action: 'finder.request', detail: { text: redactPII(text), channel: user.channel } });

    // Per-user request cap, before any spend.
    if (this.quota.remaining(user.userId, 'requests') <= 0) {
      return this.finish(user, { ...base(0), kind: 'rate_limited', message: COPY.rateLimited });
    }
    this.quota.take(user.userId, 'requests');

    // Unsafe backstop, before any spend.
    if (looksUnsafe(text)) return this.finish(user, { ...base(0), kind: 'refused', message: COPY.unsafe });

    // 1. Understand.
    let query: StructuredQuery;
    try {
      query = await this.classify(user, text, ledger);
    } catch (e) {
      if (!(e instanceof ModelError)) throw e;
      audit.write({ subjectId: requestId, userId: user.userId, actor: 'system', action: 'finder.classify_failed', detail: { error: e.message } });
      return this.finish(user, { ...base(0), kind: 'clarify', question: 'What are you looking for?', buttons: ['Food', 'Drinks', 'Party', 'Event'] });
    }

    if (query.topic === 'unsafe') return this.finish(user, { ...base(0), kind: 'refused', message: COPY.unsafe, intent: query.intent });
    if (query.topic === 'off_topic') return this.finish(user, { ...base(0), kind: 'off_topic', message: offTopicCopy(user.channel) });
    // 2. Clarify only if needed.
    if (query.clarify) {
      return this.finish(user, { ...base(0), kind: 'clarify', question: query.clarify.question, buttons: query.clarify.options, intent: query.intent });
    }

    const limits = mergeLimits(user.limits, query);
    const window = resolveWindow(query.when, clock.now(), this.tz);
    const areas = query.area ? (query.near ? areaWithNeighbours(query.area) : [query.area]) : [];

    // Answer cache.
    const cacheKey = this.answerKey(user, query, limits, window);
    const hit = this.answerCache.get(cacheKey);
    if (hit) {
      audit.write({ subjectId: requestId, userId: user.userId, actor: 'agent', action: 'finder.cache_hit', detail: { key: cacheKey } });
      return this.finish(user, { ...hit, requestId, cached: true, cost: ledger.summary() });
    }

    const notes: string[] = [];
    const candidates = new Map<string, Candidate>();
    const need = query.venueName ? 1 : 3;
    const goodCount = () => [...candidates.values()].filter((c) => c.good).length;
    const usableCount = () => candidates.size;

    // 3. Level 1: our database.
    await this.level1(query, limits, window, areas, user, candidates, grounding);
    let levelReached: 1 | 2 | 3 = 1;
    audit.write({ subjectId: requestId, userId: user.userId, actor: 'agent', action: 'finder.level1', detail: { candidates: candidates.size, good: goodCount() } });

    // 4. Escalate only if needed.
    if (goodCount() < need) {
      const l2Quota = this.quota.remaining(user.userId, 'level2') > 0;
      const l2Month = this.quota.spendAllows(user.userId, ledger.total() + LEVEL_ESTIMATE_USD[2]);
      if (!l2Quota) notes.push(COPY.liveLimitReached);
      else if (!l2Month) notes.push(COPY.monthlyLimitReached);
      else if (!this.breaker.reserve(2, LEVEL_ESTIMATE_USD[2])) notes.push(COPY.budgetBreaker);
      else {
        this.quota.take(user.userId, 'level2');
        levelReached = 2;
        let slow = false;
        try {
          slow = await this.level2(requestId, user, query, limits, window, areas, candidates, grounding, ledger);
        } finally {
          this.breaker.settle(2, LEVEL_ESTIMATE_USD[2], ledger.byLevel(2));
        }
        if (slow) notes.push(COPY.sourcesSlow);
        audit.write({ subjectId: requestId, userId: user.userId, actor: 'agent', action: 'finder.level2', detail: { candidates: candidates.size }, costUsd: ledger.byLevel(2) });
      }
    }

    let followUp: { via: 'push' | 'whatsapp'; notice: string } | undefined;
    if (levelReached === 2 && usableCount() < need) {
      const allowed = this.limits.deepPerDay > 0 && user.signedIn && user.phoneVerified;
      const l3Quota = this.quota.remaining(user.userId, 'level3') > 0;
      const l3Month = this.quota.spendAllows(user.userId, ledger.total() + LEVEL_ESTIMATE_USD[3]);
      if (!allowed || !l3Quota) {
        if (this.limits.deepPerDay > 0 && usableCount() === 0) notes.push(COPY.deepLimitReached);
      } else if (!l3Month) notes.push(COPY.monthlyLimitReached);
      else if (!this.breaker.reserve(3, LEVEL_ESTIMATE_USD[3])) notes.push(COPY.budgetBreaker);
      else {
        this.quota.take(user.userId, 'level3');
        levelReached = 3;
        followUp = {
          via: user.channel === 'whatsapp' ? 'whatsapp' : 'push',
          notice: "Checking Instagram and the web, I'll message you.",
        };
        try {
          await this.level3(requestId, user, query, limits, window, areas, candidates, grounding, ledger);
        } finally {
          this.breaker.settle(3, LEVEL_ESTIMATE_USD[3], ledger.byLevel(3));
        }
        audit.write({ subjectId: requestId, userId: user.userId, actor: 'agent', action: 'finder.level3', detail: { candidates: candidates.size }, costUsd: ledger.byLevel(3) });
      }
    }

    // 5. Rank, and drop anything not grounded in a tool result.
    const ranked = [...candidates.values()].sort((a, b) => Number(b.good) - Number(a.good) || b.score - a.score);
    const grounded = ranked.filter((c) => {
      const ok = grounding.isGrounded(c.option);
      if (!ok) audit.write({ subjectId: requestId, userId: user.userId, actor: 'system', action: 'finder.dropped_ungrounded', detail: { title: c.option.title } });
      return ok;
    });
    const goodOnes = grounded.filter((c) => c.good);
    const max = user.channel === 'whatsapp' ? this.limits.maxOptions.whatsapp : goodOnes.length >= 3 ? 5 : this.limits.maxOptions.app;
    const picked = (goodOnes.length >= need && goodOnes.length >= 3 ? goodOnes : grounded).slice(0, max).map((c) => c.option);

    if (picked.length === 0) {
      const closest = await this.closest(query, limits, user, grounding);
      await this.d.tools.queue.insert({ kind: 'demand', query: redactPII(text), structured: query as unknown as Record<string, unknown>, foundBy: requestId });
      const answer: FinderAnswer = {
        ...base(levelReached),
        kind: 'no_results',
        intent: query.intent,
        message: noResultsMessage(query, window, closest, this.tz),
        closest,
        notes,
        offerAlert: true,
        feedback: COPY.feedback,
      };
      this.answerCache.set(cacheKey, answer, TTL.negative);
      return this.finish(user, answer);
    }

    if (picked.every((o) => o.trust === 'unconfirmed')) {
      notes.push(
        picked.some((o) => o.level === 3)
          ? "I found this on Instagram, but haven't confirmed it yet. Check the link before you go."
          : "I found this online, but haven't confirmed it yet. Check the link before you go.",
      );
    }

    const answer: FinderAnswer = {
      ...base(levelReached),
      kind: 'options',
      intent: query.intent,
      intro: introLine(query, window, picked.length, limits),
      options: picked,
      notes,
      feedback: COPY.feedback,
      followUp,
    };
    const ttl = picked.some((o) => o.kind === 'event') ? TTL.answerEvents : TTL.answerPlaces;
    this.answerCache.set(cacheKey, answer, ttl);
    return this.finish(user, answer);
  }

  // ---------- steps ----------

  private async classify(user: UserContext, text: string, ledger: CostLedger): Promise<StructuredQuery> {
    const key = classifyKey(text);
    const cached = this.classifyCache.get(key);
    if (cached) return cached;
    const { query, response } = await classifyRequest(this.d.model, text, {
      city: user.city,
      localDate: localDayKey(this.d.clock.now(), this.tz),
      channel: user.channel,
    });
    ledger.add('model:finder.classify', response.costUsd, 1);
    this.classifyCache.set(key, query, TTL.classify);
    return query;
  }

  private async level1(
    q: StructuredQuery,
    limits: HardLimits,
    w: Window,
    areas: string[],
    user: UserContext,
    out: Map<string, Candidate>,
    grounding: GroundingLedger,
  ): Promise<void> {
    const { tools } = this.d;
    const wantsEvents = q.intent === 'event' || q.intent === 'business_event';
    if (wantsEvents && !q.venueName) {
      const res = await tools.events.search({
        city: user.city,
        from: w.from.toISOString(),
        to: w.to.toISOString(),
        categories: q.categories.length ? q.categories : undefined,
        tags: q.tags.length ? q.tags : undefined,
        areas: areas.length ? areas : undefined,
      });
      for (const e of res.data) {
        grounding.addRecord(e.id);
        const venue = e.venueId ? await tools.places.get(e.venueId) : undefined;
        const c = this.eventCandidate(e, venue, q, limits, areas, 1);
        if (c) out.set(e.id, c);
      }
      return;
    }
    if (wantsEvents && q.venueName) {
      // "What's on at X this weekend": events at that venue only.
      const venue = (await tools.places.search({ city: user.city, nameContains: q.venueName })).data[0];
      if (venue) {
        const res = await tools.events.search({ city: user.city, from: w.from.toISOString(), to: w.to.toISOString(), venueId: venue.id });
        for (const e of res.data) {
          grounding.addRecord(e.id);
          const c = this.eventCandidate(e, venue, { ...q, tags: [] }, limits, [], 1);
          if (c) out.set(e.id, c);
        }
      }
      return;
    }
    const res = await tools.places.search({
      city: user.city,
      categories: q.categories.length ? q.categories : undefined,
      tags: q.tags.length && !q.venueName ? q.tags : undefined,
      areas: areas.length ? areas : undefined,
      nameContains: q.venueName,
    });
    for (const p of res.data) {
      grounding.addRecord(p.id);
      const c = this.placeCandidate(p, q, limits, w, areas, 1);
      if (c) out.set(p.id, c);
    }
  }

  private async level2(
    requestId: string,
    user: UserContext,
    q: StructuredQuery,
    limits: HardLimits,
    w: Window,
    areas: string[],
    out: Map<string, Candidate>,
    grounding: GroundingLedger,
    ledger: CostLedger,
  ): Promise<boolean> {
    const { tools } = this.d;
    const query = webQuery(q, user.city);
    let results = this.searchCache.get(query);
    if (!results) {
      const r = await tools.web.search({ query, count: 5, country: 'KE' });
      ledger.add('tool:web.search', r.costUsd, 2);
      results = r.data.map((x) => ({ title: x.title, url: x.url }));
      this.searchCache.set(query, results, TTL.search);
    }
    const urls = results.slice(0, this.limits.pagesPerRequest).map((r) => r.url);
    const perPageTimeout = Math.floor(this.limits.wallClockMs.level2 / Math.max(1, urls.length));
    let slow = false;
    const finds = new Map<string, LiveFind>();

    for (const url of urls) {
      let cached = this.extractCache.get(url);
      if (!cached) {
        let page: ExtractedPage;
        try {
          const r = await tools.pages.fetch(url, { timeoutMs: perPageTimeout });
          ledger.add('tool:pages.fetch', r.costUsd, 2);
          page = r.data;
        } catch {
          slow = true;
          continue;
        }
        try {
          const result = await extractFromText(this.d.model, url, `${page.title}\n${page.markdown}`, { city: user.city });
          if (result.response) ledger.add('model:finder.extract', result.response.costUsd, 2);
          cached = { result: { ...result, response: undefined }, page: { sourceType: page.sourceType } };
          this.extractCache.set(url, cached, TTL.page);
        } catch (e) {
          if (!(e instanceof ModelError)) throw e;
          slow = true;
          continue;
        }
      }
      this.noteExtraction(requestId, user, url, cached.result);
      grounding.addFetched(url, cached.result.cleanedText);
      for (const item of cached.result.items) addFind(finds, item, { url, sourceType: cached.page.sourceType, seenAt: this.d.clock.now().toISOString() }, 2);
    }
    await this.absorbFinds(requestId, user, q, limits, w, areas, finds, out, grounding);
    return slow;
  }

  private async level3(
    requestId: string,
    user: UserContext,
    q: StructuredQuery,
    limits: HardLimits,
    w: Window,
    areas: string[],
    out: Map<string, Candidate>,
    grounding: GroundingLedger,
    ledger: CostLedger,
  ): Promise<void> {
    const { tools } = this.d;
    const query = q.venueName ?? [...q.tags.map((t) => t.replace(/_/g, ' ')), q.area].filter(Boolean).join(' ');
    const r = await tools.social.search({ query, city: user.city, maxPosts: 10 });
    ledger.add('tool:social.search', r.costUsd, 3);
    const finds = new Map<string, LiveFind>();
    for (const post of r.data) {
      const text = postText(post);
      let result: ExtractResult;
      try {
        result = await extractFromText(this.d.model, post.url, text, { city: user.city, postedAt: post.postedAt });
      } catch (e) {
        if (!(e instanceof ModelError)) throw e;
        continue;
      }
      if (result.response) ledger.add('model:finder.extract', result.response.costUsd, 3);
      this.noteExtraction(requestId, user, post.url, result);
      grounding.addFetched(post.url, result.cleanedText);
      for (const item of result.items) addFind(finds, item, { url: post.url, sourceType: 'social', seenAt: post.postedAt }, 3);
    }
    await this.absorbFinds(requestId, user, q, limits, w, areas, finds, out, grounding);
  }

  private noteExtraction(requestId: string, user: UserContext, url: string, r: ExtractResult) {
    if (r.injectionFlagged || r.dropped.length) {
      this.d.audit.write({
        subjectId: requestId,
        userId: user.userId,
        actor: 'system',
        action: 'finder.untrusted_content',
        detail: { url, injectionFlagged: r.injectionFlagged, dropped: r.dropped.map((x) => `${x.name}: ${x.reason}`).join('; ') },
      });
    }
  }

  /** Match live finds to known records, send new ones to the queue, and add those that fit. */
  private async absorbFinds(
    requestId: string,
    user: UserContext,
    q: StructuredQuery,
    limits: HardLimits,
    w: Window,
    areas: string[],
    finds: Map<string, LiveFind>,
    out: Map<string, Candidate>,
    grounding: GroundingLedger,
  ): Promise<void> {
    const { tools } = this.d;
    for (const f of finds.values()) {
      if (f.item.kind === 'place') {
        const known = await tools.places.findByName(user.city, f.item.name);
        if (known) {
          grounding.addRecord(known.id);
          if (!out.has(known.id)) {
            const c = this.placeCandidate(known, q, limits, w, areas, f.level);
            if (c) out.set(known.id, c);
          }
          continue;
        }
      } else if (f.item.start) {
        const known = await tools.events.findByTitle(user.city, f.item.name, f.item.start.slice(0, 10));
        if (known) {
          grounding.addRecord(known.id);
          if (!out.has(known.id)) {
            const venue = known.venueId ? await tools.places.get(known.venueId) : undefined;
            const c = this.eventCandidate(known, venue, q, limits, areas, f.level);
            if (c) out.set(known.id, c);
          }
          continue;
        }
      }
      const venue = f.item.venueName ? await tools.places.findByName(user.city, f.item.venueName) : undefined;
      const conf = liveConfidence(f, Boolean(venue));
      await tools.queue.insert({
        kind: f.item.kind,
        name: f.item.name,
        fields: { ...f.item, venueId: venue?.id },
        sources: f.sources.map((s) => ({ url: s.url, seenAt: s.seenAt })),
        confidence: conf,
        foundBy: requestId,
      });
      const c = this.liveCandidate(f, venue, conf, q, limits, w, areas);
      if (c) out.set(c.option.refId, c);
    }
  }

  // ---------- candidates ----------

  private placeCandidate(p: Place, q: StructuredQuery, limits: HardLimits, w: Window, areas: string[], level: 1 | 2 | 3): Candidate | undefined {
    const check = checkPlace(p, limits);
    if (!check.ok) return undefined;
    if (q.partySize && q.partySize >= 10 && (p.capacity === undefined || p.capacity < q.partySize)) return undefined;
    if (w.checkHours && !placeOpenIn(p, w, this.tz)) return undefined;
    const now = this.d.clock.now();
    const fresh = now.getTime() - new Date(p.checkedAt).getTime() <= PLACE_FRESH_MS;
    const tagFit = q.tags.length ? q.tags.filter((t) => p.tags.includes(t)).length / q.tags.length : 1;
    const score = 0.35 * tagFit + 0.2 * ((p.rating ?? 3) / 5) + 0.2 * p.confidence + 0.15 * (fresh ? 1 : 0) + 0.1 * areaFit(p.area, q.area, areas);
    const option: FinderOption = {
      refId: p.id,
      origin: 'database',
      kind: 'place',
      title: p.name,
      area: p.area,
      priceFromKes: p.avgSpendKes,
      why: placeWhy(p, q, limits, w, this.tz),
      trust: p.trust,
      trustLabel: trustLabel(p.trust),
      confidence: p.confidence,
      freshness: { checkedAt: p.checkedAt, label: freshnessLabel(p.checkedAt, now) },
      sources: p.sources,
      cautions: check.cautions,
      actions: this.placeActions(p, q),
      level,
    };
    return { option, score, good: p.confidence >= GOOD_CONFIDENCE && fresh && p.trust !== 'unconfirmed' };
  }

  private eventCandidate(
    e: TonightEvent,
    venue: Place | undefined,
    q: StructuredQuery,
    limits: HardLimits,
    areas: string[],
    level: 1 | 2 | 3,
  ): Candidate | undefined {
    const check = checkEvent(e, limits, venue);
    if (!check.ok) return undefined;
    const now = this.d.clock.now();
    const fresh = now.getTime() - new Date(e.checkedAt).getTime() <= EVENT_FRESH_MS;
    const tagFit = q.tags.length ? q.tags.filter((t) => e.tags.includes(t)).length / q.tags.length : 1;
    const score = 0.4 * tagFit + 0.25 * e.confidence + 0.2 * (fresh ? 1 : 0) + 0.15 * areaFit(e.area, q.area, areas);
    const actions: OptionAction[] = [{ kind: 'plan_this' }];
    if (e.ticketUrl) actions.push({ kind: 'tickets', url: e.ticketUrl });
    actions.push({ kind: 'directions', url: this.d.tools.maps.directionsUrl(e.venueName, e.area) }, { kind: 'save' });
    const option: FinderOption = {
      refId: e.id,
      origin: 'database',
      kind: 'event',
      title: e.title,
      area: e.area,
      startsAt: e.start,
      priceFromKes: e.priceMinKes,
      why: eventWhy(e.tags, q, e.start, e.venueName, e.area, e.priceMinKes, this.tz),
      trust: e.trust,
      trustLabel: trustLabel(e.trust),
      confidence: e.confidence,
      freshness: { checkedAt: e.checkedAt, label: freshnessLabel(e.checkedAt, now) },
      sources: e.sources,
      cautions: check.cautions,
      actions,
      level,
    };
    return { option, score, good: e.confidence >= GOOD_CONFIDENCE && fresh && e.trust !== 'unconfirmed' };
  }

  private liveCandidate(
    f: LiveFind,
    venue: Place | undefined,
    conf: number,
    q: StructuredQuery,
    limits: HardLimits,
    w: Window,
    areas: string[],
  ): Candidate | undefined {
    const it = f.item;
    const area = it.area ?? venue?.area;
    const cautions: string[] = [];
    // Hard limits we cannot confirm from a page are treated as not met.
    if (limits.diet.length) return undefined;
    if (limits.noAlcohol && (venue?.alcoholFocus || it.tags.some((t) => /bar|wine|beer|cocktail/.test(t)))) return undefined;
    const price = it.kind === 'event' ? it.priceMinKes : (it.avgSpendKes ?? it.priceMinKes);
    if (limits.budgetMaxKes !== undefined && price !== undefined && price > limits.budgetMaxKes) return undefined;
    if (limits.budgetMaxKes !== undefined && price === undefined) cautions.push('Price not listed.');
    if (limits.ageYears !== undefined && it.ageMin !== undefined && limits.ageYears < it.ageMin) return undefined;
    if (areas.length) {
      if (area && !areas.some((a) => a.toLowerCase() === area.toLowerCase())) return undefined;
      if (!area) cautions.push('Area not confirmed.');
    }
    if (it.kind === 'event') {
      if (!it.start) return undefined;
      const t = new Date(it.start).getTime();
      if (Number.isNaN(t) || t < w.from.getTime() - 4 * HOUR || t > w.to.getTime()) return undefined;
    }
    for (const a of limits.allergies) cautions.push(`Allergen info for ${a} not confirmed. Tell the venue before you order.`);

    const trust = liveTrust(f);
    const now = this.d.clock.now();
    const seenAt = f.sources[0]!.seenAt;
    const sources: SourceLink[] = f.sources.map((s) => ({ url: s.url, label: SOURCE_LABEL[s.sourceType], seenAt: s.seenAt }));
    const actions: OptionAction[] = [{ kind: 'plan_this' }];
    const ticket = f.sources.find((s) => s.sourceType === 'ticketing');
    if (it.kind === 'event' && ticket) actions.push({ kind: 'tickets', url: ticket.url });
    if (area) actions.push({ kind: 'directions', url: this.d.tools.maps.directionsUrl(it.venueName ?? it.name, area) });
    actions.push({ kind: 'save' });
    const tagFit = q.tags.length ? q.tags.filter((t) => it.tags.includes(t)).length / q.tags.length : 0.5;
    const option: FinderOption = {
      refId: `live:${f.key}`,
      origin: 'live',
      kind: it.kind,
      title: it.name,
      area,
      startsAt: it.start,
      priceFromKes: price,
      why:
        it.kind === 'event'
          ? eventWhy(it.tags, q, it.start!, it.venueName ?? venue?.name ?? '', area ?? '', price, this.tz)
          : [area, priceText(price, 'place'), `seen on ${SOURCE_LABEL[bestSource(f).sourceType].toLowerCase()}`].filter(Boolean).join(' · '),
      trust,
      trustLabel: trustLabel(trust),
      confidence: conf,
      freshness: { checkedAt: seenAt, label: freshnessLabel(seenAt, now) },
      sources,
      cautions,
      actions,
      level: f.level,
    };
    return { option, score: 0.35 * tagFit + 0.3 * conf + 0.1 * areaFit(area ?? '', q.area, areas), good: false };
  }

  private placeActions(p: Place, q: StructuredQuery): OptionAction[] {
    const a: OptionAction[] = [{ kind: 'plan_this' }];
    const b = p.booking;
    if (b.kind === 'whatsapp' && b.optedIn) a.push({ kind: 'request_table', route: 'whatsapp_request' });
    else if (b.kind === 'whatsapp') {
      const size = q.partySize ? `${q.partySize} people` : 'a table';
      a.push({ kind: 'message_venue', url: this.d.tools.whatsapp.deepLink(b.venueRef, `Hello, I'd like to book ${size}. Is that possible?`) });
    } else if (b.kind === 'partner') a.push({ kind: 'book', route: 'partner' });
    else if (b.kind === 'phone') a.push({ kind: 'call_yourself' });
    a.push({ kind: 'directions', url: this.d.tools.maps.directionsUrl(p.name, p.area) }, { kind: 'save' });
    return a;
  }

  private async closest(q: StructuredQuery, limits: HardLimits, user: UserContext, grounding: GroundingLedger): Promise<FinderOption[]> {
    const now = this.d.clock.now();
    const wide: Window = { from: startOfLocalDay(now, this.tz), to: new Date(now.getTime() + 14 * DAY), checkHours: false, label: '' };
    const relaxed: StructuredQuery = { ...q, area: undefined };
    const out = new Map<string, Candidate>();
    if (!q.tags.length && !q.venueName) return [];
    await this.level1(relaxed, limits, wide, [], user, out, grounding);
    return [...out.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map((c) => c.option);
  }

  private answerKey(user: UserContext, q: StructuredQuery, l: HardLimits, w: Window): string {
    return JSON.stringify([
      user.city,
      user.channel === 'whatsapp' ? 'wa' : 'app',
      q.intent,
      q.categories,
      [...q.tags].sort(),
      q.venueName ? normalise(q.venueName) : '',
      q.area ?? '',
      q.near,
      Math.floor(w.from.getTime() / HOUR),
      Math.floor(w.to.getTime() / HOUR),
      // Hard limits are keyed exactly: a band would let a cached answer break a lower budget or age (plan 03, G3).
      l.budgetMaxKes ?? 'any',
      q.partySize ? Math.ceil(q.partySize / 5) : 0,
      [...l.diet].sort(),
      [...l.allergies].sort(),
      l.noAlcohol,
      l.ageYears ?? 'age?',
      user.signedIn && user.phoneVerified && this.limits.deepPerDay > 0,
    ]);
  }

  private finish(user: UserContext, a: FinderAnswer): FinderAnswer {
    // Every request's spend counts toward the user's monthly cap, cache hits included (they cost the classify call at most).
    this.quota.addSpend(user.userId, a.cost.totalUsd);
    this.d.audit.write({
      subjectId: a.requestId,
      userId: user.userId,
      actor: 'agent',
      action: 'finder.answer',
      detail: { kind: a.kind, level: a.levelReached, options: a.kind === 'options' ? a.options.length : 0, cached: a.cached },
      costUsd: a.cost.totalUsd,
    });
    return a;
  }
}

// ---------- helpers ----------

function mergeLimits(user: HardLimits, q: StructuredQuery): HardLimits {
  const budgets = [user.budgetMaxKes, q.budgetMaxKes].filter((b): b is number => b !== undefined);
  return {
    ...user,
    diet: [...new Set([...user.diet, ...q.diet])],
    budgetMaxKes: budgets.length ? Math.min(...budgets) : undefined,
  };
}

function areaFit(area: string, wanted: string | undefined, areas: string[]): number {
  if (!wanted) return 0.5;
  if (area.toLowerCase() === wanted.toLowerCase()) return 1;
  return areas.some((a) => a.toLowerCase() === area.toLowerCase()) ? 0.6 : 0;
}

/** Whether a place is open at any point inside the window. */
export function placeOpenIn(p: Place, w: Window, tz: CityTime): boolean {
  const from = w.from.getTime();
  const to = w.to.getTime();
  // Start the day before, for opening hours that run past midnight.
  for (let day = startOfLocalDay(new Date(from - DAY), tz).getTime(); day <= to; day += DAY) {
    const wd = localParts(new Date(day), tz).weekday;
    for (const h of p.hours) {
      if (!h.days.includes(wd)) continue;
      const open = day + hhmm(h.open) * MINUTE;
      let close = day + hhmm(h.close) * MINUTE;
      if (close <= open) close += DAY;
      if (open < to && close > from) return true;
    }
  }
  return false;
}

function placeWhy(p: Place, q: StructuredQuery, limits: HardLimits, w: Window, tz: CityTime): string {
  const matched = q.tags.filter((t) => p.tags.includes(t)).map(tagLabel);
  const parts: string[] = [];
  if (matched.length) parts.push(matched.join(', '));
  parts.push(p.area);
  const price = priceText(p.avgSpendKes, 'place');
  if (price) parts.push(price);
  const diets = limits.diet.filter((d) => p.diet.includes(d));
  if (diets.length) parts.push(diets.join(', ').replace(/_/g, '-'));
  if (q.partySize && p.capacity) parts.push(`fits ${p.capacity}`);
  if (w.checkHours) {
    const wd = localParts(w.from, tz).weekday;
    const h = p.hours.find((x) => x.days.includes(wd));
    if (h) parts.push(`open ${fmtClock(h.open)} to ${fmtClock(h.close)}`);
  }
  return parts.join(' · ');
}

function eventWhy(tags: string[], q: StructuredQuery, start: string, venueName: string, area: string, price: number | undefined, tz: CityTime): string {
  const matched = q.tags.filter((t) => tags.includes(t)).map(tagLabel);
  return [matched.join(', ') || undefined, fmtLocal(start, tz), [venueName, area].filter(Boolean).join(', ') || undefined, priceText(price, 'event')]
    .filter(Boolean)
    .join(' · ');
}

function subjectOf(q: StructuredQuery): string {
  if (q.venueName) return q.venueName;
  if (q.tags.length) return q.tags.map((t) => tagLabel(t).toLowerCase()).join(' ');
  return q.categories[0] ?? 'that';
}

function introLine(q: StructuredQuery, w: Window, n: number, l: HardLimits): string {
  const where = q.area ? (q.near ? ` near ${q.area}` : ` in ${q.area}`) : '';
  const when = w.label ? ` ${w.label}` : '';
  const budget = l.budgetMaxKes !== undefined ? ` under ${formatKes(l.budgetMaxKes)}` : '';
  return `Here ${n === 1 ? 'is 1 pick' : `are ${n} picks`} for ${subjectOf(q)}${where}${when}${budget}.`;
}

function noResultsMessage(q: StructuredQuery, w: Window, closest: FinderOption[], tz: CityTime): string {
  const where = q.area ? ` in ${q.area}` : '';
  const when = w.label ? ` ${w.label}` : '';
  let m = `I couldn't find ${subjectOf(q)}${where}${when}.`;
  if (closest.length) {
    m += ` Closest: ${closest
      .map((o) => `${o.title}${o.startsAt ? ` (${fmtLocal(o.startsAt, tz)}, ${o.area})` : o.area ? ` (${o.area})` : ''}`)
      .join(', or ')}.`;
  }
  return `${m} Want me to tell you if one shows up?`;
}

function webQuery(q: StructuredQuery, city: string): string {
  const words = [...q.tags.map((t) => t.replace(/_/g, ' '))];
  if (q.venueName) words.push(q.venueName);
  if (!words.length && q.categories[0]) words.push(q.categories[0]);
  if (q.area) words.push(q.area);
  words.push(city);
  return words.join(' ');
}

function postText(p: SocialPost): string {
  return [p.caption, p.imageText ? `Poster text: ${p.imageText}` : ''].filter(Boolean).join('\n');
}

function addFind(
  finds: Map<string, LiveFind>,
  item: ExtractedItem,
  source: { url: string; sourceType: ExtractedPage['sourceType']; seenAt: string },
  level: 2 | 3,
) {
  const key = normalise(item.name).replace(/\s+/g, '-');
  const existing = finds.get(key);
  if (existing) {
    if (!existing.sources.some((s) => s.url === source.url)) existing.sources.push(source);
    existing.item = { ...item, ...stripUndefined(existing.item) };
    return;
  }
  finds.set(key, { key, item, sources: [source], level });
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Simplified confidence from doc 16, capped so live finds never count as verified. */
function liveConfidence(f: LiveFind, venueKnown: boolean): number {
  const rel = Math.max(...f.sources.map((s) => SOURCE_RELIABILITY[s.sourceType]));
  const fields = f.item.kind === 'event' ? [f.item.start, f.item.area ?? f.item.venueName, f.item.priceMinKes] : [f.item.area, f.item.avgSpendKes ?? f.item.priceMinKes];
  const completeness = fields.filter((x) => x !== undefined).length / fields.length;
  const agreement = f.sources.length >= 2 ? 1 : 0.3;
  const raw = 0.3 * rel + 0.2 * completeness + 0.2 * agreement + 0.15 * (venueKnown ? 1 : 0);
  return Math.min(LIVE_CONFIDENCE_CAP, Math.round(raw * 100) / 100);
}

function bestSource(f: LiveFind): LiveFind['sources'][number] {
  return [...f.sources].sort((a, b) => SOURCE_RELIABILITY[b.sourceType] - SOURCE_RELIABILITY[a.sourceType])[0]!;
}

function liveTrust(f: LiveFind): TrustLabel {
  if (f.level === 3) return 'unconfirmed';
  if (f.sources.length >= 2 || f.sources.some((s) => s.sourceType === 'venue_site' || s.sourceType === 'ticketing')) return 'found';
  return 'unconfirmed';
}
