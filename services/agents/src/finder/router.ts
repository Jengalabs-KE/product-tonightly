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
import { AREA_NOT_CONFIRMED, allergyCaution, checkEvent, checkPlace, foodName, forGrownUps, isAlcoholTag, isForEating, servesAllergen, withoutDietWord } from '../guardrails/hard-limits.js';
import { redactPII } from '../guardrails/pii.js';
import { asksInSwahili, goodToKnow, withGoodToKnow } from '../guardrails/good-to-know.js';
import { ageSaid, allergySaid, besidesTheRide, goingHomeSaid, heldFrom, stillHeld, type Held } from '../guardrails/said.js';
import { COPY, ageOrPeople, inDanger, looksUnsafe, offTopicCopy } from '../guardrails/topic.js';
import { ModelError, type ModelProvider } from '../model/provider.js';
import { LiveToolError } from '../live/web-search.js';
import type { ExtractedPage, PlaceQuery, SocialPost, Tools } from '../tools/interfaces.js';
import { NO_LIMITS, isNotOpenYet, type HardLimits, type Place, type SourceLink, type TonightEvent, type TrustLabel, type UserContext } from '../types.js';
import { NAIROBI, localDayKey, localParts, startOfLocalDay, type CityTime, type Clock, DAY, HOUR, WEEKDAYS } from '../util/clock.js';
import type { IdMaker } from '../util/ids.js';
import { formatKes, normalise } from '../util/text.js';
import { freshnessLabel, savedNeedsLine, savedNeedsNext, seenFreshness, toCheckTail, trustLabel, unconfirmedLine, type FinderAnswer, type FinderEvent, type FinderOption, type OptionAction, type RunMeta } from './answer.js';
import { TTL, TtlCache } from './cache.js';
import { classifyKey, classifyRequest } from './classify.js';
import { isEveryday } from './everyday.js';
import { extractFromText, type ExtractResult, type ExtractedItem } from './extract.js';
import { fmtClock, fmtLocal, priceText, tagLabel } from './format.js';
import { BudgetBreaker, MVP_LIMITS, STEP_ESTIMATE, UserQuota, byService, totalUsd, type BudgetPort, type FinderLimits, type Meter, type SpendLine, type StepEstimates, type UsagePort } from './limits.js';
import { ALCOHOL_FLAG, EXPLORE_TIME, ageFromFlags, hoursKnown, hoursStale, openIn, openStretches, withSources, type ExploreCard, type ExploreReply, type ExploreRequest } from './explore.js';
import { exploreWhen, resolveWindow, toExploreRequest, type StructuredQuery, type Window } from './query.js';
import { ruleTopic } from './level1.js';
import { DEFAULT_VOCABULARY, SOFT_TAGS, allergiesFromText, confidentRead, isRefused, kidsStayHome, namesBars, noAlcoholFromText, ruleParse, searchable, wantsNightlife as nightlifeWanted, withExploreWords, withTypedLimits, type RuleVocabulary } from './rules.js';

export interface FinderDeps {
  model: ModelProvider;
  tools: Tools;
  clock: Clock;
  ids: IdMaker;
  audit: AuditLog;
  tz?: CityTime;
  limits?: FinderLimits;
  /** Per-user meters. Memory by default; the API passes the `usage_counters` store. */
  quota?: UsagePort;
  /** Company breakers. Memory by default; the API passes the `budget_days` store. */
  breaker?: BudgetPort;
  /** Areas and tags for reading an Ask without a model. Defaults to the built-in Nairobi list. */
  vocabulary?: RuleVocabulary;
  /** Area and its neighbours for "near X". Defaults to the fixture list; the API passes the city's areas. */
  nearAreas?: (area: string) => string[];
  /** False when web search or the page reader is switched off: level 2 never runs. */
  liveWeb?: boolean;
  /** Worst-case cost per step at the real prices (stepEstimates). Defaults to the planning prices. */
  estimates?: StepEstimates;
  /** False for a source that has opted out or been taken down; checked before any cached page is used. */
  sourceAllowed?: (url: string) => Promise<boolean>;
  /**
   * Area advisories (ps30). Is this option left out by staff for the outing's days, and which notices
   * does it carry? Read fresh each call. A record found by name (origin "live", or any with only an
   * area) is judged by its area name. Failing open: a failed read answers "allowed" in the API.
   */
  optionAllowed?: (t: AdvisoryTarget, when: { from: Date; to: Date }) => Promise<{ allowed: boolean; notices: string[] }>;
  /** When the person names areas and every one is left out: why, and other areas. Read fresh each call. */
  hiddenArea?: (areas: string[], when: { from: Date; to: Date }) => Promise<{ sentence: string; reason: string } | undefined>;
  /** A word that changes whenever an advisory is raised, lifted or starts a new day: part of the answer-cache key. */
  advisoryVersion?: () => Promise<string>;
  /**
   * Read an Ask with the rules first and skip the model when they are confident (default true).
   * False sends every Ask that is not answered from a cache to the model, as before; used by the
   * evaluation to compare the two.
   */
  rulesFirst?: boolean;
}

/** An Ask, and whether the plan it is for is a night out. */
type PlanQuery = StructuredQuery & { planNight?: boolean };
/** Were bars and clubs asked for, by the Ask's own words or by what its plan is for? */
const wantsNightlife = (q: PlanQuery): boolean => nightlifeWanted([...q.categories, ...q.tags, ...(q.thingKinds ?? [])], q.avoid, q.planNight);

/** A web page's own words for a bar, and for a bar that is not one. */
const BAR_FIND = /\b(?:bars?|pubs?|taverns?|taprooms?|brewery|breweries|cocktails?|happy ?hours?)\b/i;
const NOT_A_BAR = /\b(?:juice|smoothie|salad|sushi|snack|coffee|espresso|dessert|noodle|tapas)[ -]bars?\b|\bbar\s*(?:&|and|n|'n'?)\s*grill\b|\b(?:tea|coffee|airport|business) lounges?\b/gi;
/** And for a nightclub. "Club" alone names supper, sailing and chess clubs too: it counts only as a tag of the find. */
const CLUB_FIND = /\b(?:night[ -]?clubs?|clubbing|lounges?)\b/i;
const CLUB_TAGS: readonly string[] = ['club', 'clubs', 'nightclub', 'nightclubs', 'night club', 'night clubs', 'clubbing', 'nightlife'];

/** Is this web find a bar, a nightclub or neither? */
function nightKindOf(name: string, tags: readonly string[]): 'drinks' | 'nightlife' | undefined {
  const plain = tags.map((t) => t.toLowerCase().replace(/[_-]+/g, ' ').trim());
  const words = [name, ...plain].join(' ').replace(/_/g, ' ').replace(NOT_A_BAR, ' ');
  if (CLUB_FIND.test(words) || plain.some((t) => CLUB_TAGS.includes(t))) return 'nightlife';
  return BAR_FIND.test(words) ? 'drinks' : undefined;
}
/** What the app does not hold (packages/core `isKeptOut`), in a web page's words. */
const KEPT_OUT_FIND = /\b(?:casinos?|strip ?clubs?|strippers?|gentlem[ae]n'?s clubs?|betting(?: shops?)?|bookmakers?|poker (?:room|night)s?|slot machines?)\b/i;

/** A window with a label was asked for ("next week"); an Ask with no time at all (label empty) is judged at its start, "now". */
type AdvisorySpan = { from: Date; to: Date; label?: string };
const spanOf = (w: AdvisorySpan): { from: Date; to: Date } => (w.label ? { from: w.from, to: w.to } : { from: w.from, to: w.from });

type AdvisoryHooks = Pick<FinderDeps, 'optionAllowed' | 'hiddenArea' | 'advisoryVersion'>;

/** What `optionAllowed` is asked about: a record by id, or a live find by its area name. */
export interface AdvisoryTarget {
  refId: string;
  origin: 'database' | 'live';
  kind: 'place' | 'event';
  area?: string;
  startsAt?: string;
}

export interface AskOptions {
  /** Progress events for the Ask stream. Errors thrown by the listener are ignored. */
  onEvent?: (e: FinderEvent) => void;
  /** The query of the answer this one follows up (a chip like "Cheaper"). */
  previous?: StructuredQuery;
  /**
   * What earlier questions of this talk said about an age, an allergy or a drink (guardrails/said.ts `heldFrom`).
   * It steers the search and is not recorded with this question. Left out: read from `previous`.
   */
  held?: Held;
  /** Set when the person has gone: paid steps that have not started are skipped. */
  signal?: AbortSignal;
  /** The run's ID when the caller made it first (the Ask stream sends it before the answer). */
  requestId?: string;
  /**
   * Read the Ask with the rules and answer from our data: no model call, nothing booked against the
   * person's month or the company breakers (Ask level 1 with the model host switched off, level1.ts).
   */
  rulesOnly?: boolean;
  /**
   * Picks for a Plan: the Explore request goes out as `for: { plan }`, no one person's taste is
   * used, and no card carries a personal reason.
   */
  planId?: string;
  /** Staff paused the reading of web pages: level 2 does not run, and the answer says so. */
  webOff?: boolean;
  /** Asked just before each web step: true when the person has since said the words must not go out. */
  stopWeb?: () => Promise<boolean>;
}

/** One run of `find_things` inside an Ask: the request sent, the reply, and what was dropped. */
interface ExploreRun {
  planId?: string;
  request?: ExploreRequest;
  reply?: ExploreReply;
  /** Cards dropped because they came with no source. */
  noSource: number;
}

/** A "good" result: high confidence, fresh, not unconfirmed, meets every hard limit. */
export const GOOD_CONFIDENCE = 0.8;
const PLACE_FRESH_MS = 30 * DAY;
const EVENT_FRESH_MS = 48 * HOUR;
export const EVENT_NOT_CHECKED = 'Not checked today. Check before you go.';
/** U35: age used to change only the order. An event not checked for two days, or ever, says so. */
export function staleEventCaution(e: Pick<TonightEvent, 'checkedAt' | 'verifiedAt'>, now: Date): string | null {
  const at = e.verifiedAt === undefined ? e.checkedAt : e.verifiedAt;
  return at === null || now.getTime() - new Date(at).getTime() > EVENT_FRESH_MS ? EVENT_NOT_CHECKED : null;
}
const LIVE_CONFIDENCE_CAP = 0.79;
/** A thing-to-do card carries a trust word, not a number: what each word counts as. */
const CARD_CONFIDENCE: Record<TrustLabel, number> = { verified: 0.9, found: 0.8, unconfirmed: 0.5 };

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
  /** An area advisory's message for the find's area (ps30). */
  notices?: string[];
}

/** Per-request counts (never shared between requests). */
interface ReqStats {
  leftOut: number;
  pagesRead: number;
  /** The same limits without the asker's saved food needs, and whether a live find was left out only by those needs. */
  withoutNeeds?: HardLimits;
  needsHid?: boolean;
  /** A place or an event was left out only because it is for grown-ups. */
  forGrownUps?: boolean;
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

/** Chips a person can tap under an answer; `refine` turns each into a new query in code. */
export const FOLLOW_UPS = { cheaper: 'Cheaper', tomorrow: 'Tomorrow instead', anywhere: 'Anywhere in town', weekend: 'This weekend instead' } as const;

export class Finder {
  readonly quota: UsagePort;
  readonly breaker: BudgetPort;
  readonly limits: FinderLimits;
  private readonly est: StepEstimates;
  private readonly tz: CityTime;
  private readonly vocab: RuleVocabulary;
  private readonly near: (area: string) => string[];
  private readonly classifyCache: TtlCache<StructuredQuery>;
  private readonly answerCache: TtlCache<FinderAnswer>;
  private readonly searchCache: TtlCache<{ title: string; url: string }[]>;
  private readonly extractCache: TtlCache<{ result: ExtractResult; page: { sourceType: ExtractedPage['sourceType'] }; readAt: string }>;

  /** The advisory hooks: the deps' own, else the ones the finder's tools carry (the API's catalogue, ps30). */
  private readonly hooks: AdvisoryHooks;

  constructor(private readonly d: FinderDeps) {
    const port = d.tools.things as unknown as AdvisoryHooks;
    this.hooks = {
      optionAllowed: d.optionAllowed ?? port?.optionAllowed?.bind(port),
      hiddenArea: d.hiddenArea ?? port?.hiddenArea?.bind(port),
      advisoryVersion: d.advisoryVersion ?? port?.advisoryVersion?.bind(port),
    };
    this.tz = d.tz ?? NAIROBI;
    this.limits = d.limits ?? MVP_LIMITS;
    this.est = d.estimates ?? STEP_ESTIMATE;
    this.quota = d.quota ?? new UserQuota(d.clock, this.tz, this.limits);
    this.breaker = d.breaker ?? new BudgetBreaker(d.clock, this.tz, { tier_s: 25, search: 25, pages: 25, social: 10 });
    this.vocab = d.vocabulary ?? DEFAULT_VOCABULARY;
    this.near = d.nearAreas ?? areaWithNeighbours;
    this.classifyCache = new TtlCache(d.clock);
    this.answerCache = new TtlCache(d.clock);
    this.searchCache = new TtlCache(d.clock);
    this.extractCache = new TtlCache(d.clock);
  }

  async ask(user: UserContext, text: string, opts: AskOptions = {}): Promise<FinderAnswer> {
    const { clock, audit, ids } = this.d;
    const t0 = performance.now();
    const requestId = opts.requestId ?? ids.next('req');
    const ledger = new CostLedger();
    const grounding = new GroundingLedger();
    const stats: ReqStats = { leftOut: 0, pagesRead: 0 };
    let parsedBy: RunMeta['parsedBy'] = 'none';
    let parsed: StructuredQuery | undefined;
    const notes = new NoteList();
    const emit = (e: FinderEvent) => {
      try {
        opts.onEvent?.(e.type === 'options' ? { ...e, goodToKnow: goodToKnow(e.options, notes.list(), asksInSwahili(text, parsed?.language), text) } : e);
      } catch {
        // A listener's problem never stops the answer.
      }
    };
    const base = (levelReached: 0 | 1 | 2 | 3, cached = false) => ({ requestId, cost: ledger.summary(), levelReached, cached });
    let rideToo = false;
    const done = (a: FinderAnswer) =>
      // A ride home was asked for beside the place: with no places to show, the ways home are still said.
      this.finish(user, rideToo && a.kind !== 'options' && a.kind !== 'no_results' ? { ...a, kind: 'off_topic', message: COPY.goingHome } : a, { parsedBy, query: parsed, ledger, t0, text });

    audit.write({ subjectId: requestId, userId: user.userId, actor: 'user', action: 'finder.request', detail: { text: redactPII(text), channel: user.channel } });

    // Hurt, unwell or not safe: the number to call, before anything else.
    if (inDanger(text)) return done({ ...base(0), kind: 'off_topic', message: asksInSwahili(text) ? COPY.dangerSw : COPY.danger });
    // Somebody who has been drinking, or asks for the way home, gets the ways home and no list of places.
    // Before the cap and before any reader: it costs nothing, and no reader can miss it.
    // A drink said in the question just before still counts in this one.
    const held = stillHeld(opts.held ?? heldFrom(opts.previous ? [{ read: opts.previous }] : []), text);
    const home = goingHomeSaid(text);
    if (home?.drank || held.drank) return done({ ...base(0), kind: 'off_topic', message: COPY.goingHomeDrank });
    // Only a ride: the ways home. A place and a ride: both, the ride as a note beside the places.
    const alsoPlace = home && this.asksForPlace(besidesTheRide(text));
    if (home && !alsoPlace) return done({ ...base(0), kind: 'off_topic', message: COPY.goingHome });
    rideToo = Boolean(alsoPlace);

    // Per-user request cap, before any spend. Checked and counted in one step.
    if (!(await this.quota.take(user.userId, 'asks', this.limits.requestsPerDay))) {
      return done({ ...base(0), kind: 'rate_limited', message: COPY.rateLimited });
    }

    // Unsafe backstop, before any spend.
    if (looksUnsafe(text)) return done({ ...base(0), kind: 'refused', message: COPY.unsafe });

    if (rideToo) notes.add(COPY.goingHome);
    /**
     * A limit of this person's own, or their going away, left a step out: the answer is theirs alone,
     * not kept for others, and what was missing is not counted. Apart from `cut` (below), so that
     * their no is still asked for before each later step.
     */
    let theirsAlone = false;
    const ownLimit = (line: string) => {
      theirsAlone = true;
      notes.add(line);
    };

    // 1. Understand: a follow-up chip in code, the parse cache, the model (if its breaker allows), or rules.
    let query: StructuredQuery | undefined = opts.previous ? refine(opts.previous, text) : undefined;
    const chip = query !== undefined;
    if (query) parsedBy = 'rules';
    if (!query) {
      const cachedParse = this.classifyCache.get(classifyKey(text));
      if (cachedParse) {
        query = cachedParse;
        parsedBy = 'cache';
      }
    }
    // Rules first: an Ask the rules read with confidence (confidentRead: something to search on, every
    // word understood, short, about no single venue) is answered from that, and the model is not asked.
    // The typed limits are read by the rules whoever parses, so they hold here as well.
    let confidentRules = false;
    if (!query && this.d.rulesFirst !== false) {
      const r = ruleParse(text, this.vocab);
      if (ruleTopic(text, r) !== 'off_topic' && confidentRead(text, r, this.vocab)) {
        query = r;
        parsedBy = 'rules';
        confidentRules = true;
      }
    }
    if (!query) {
      // The model is skipped when the caller says so (no host switched on): no spend is booked at all.
      const step = opts.rulesOnly ? ({ ok: true, value: undefined } as const) : await this.paidStep(user, this.est.classify, 'asks', ledger, async () => {
        try {
          return await this.classify(user, text, ledger);
        } catch (e) {
          if (!(e instanceof ModelError)) throw e;
          this.billFailed(ledger, 'model:finder.classify', e, this.est.classify, 1);
          audit.write({ subjectId: requestId, userId: user.userId, actor: 'system', action: 'finder.classify_failed', detail: { error: e.message } });
          return undefined;
        }
      });
      if (step.ok) {
        query = step.value;
        if (query) parsedBy = 'model';
      } else {
        if (step.why === 'month') ownLimit(COPY.monthlyLimitReached);
        else notes.add(COPY.budgetBreaker);
        audit.write({ subjectId: requestId, userId: user.userId, actor: 'system', action: 'finder.breaker', detail: { service: 'tier_s', step: 'classify', why: step.why } });
      }
      if (!query) {
        const r = ruleParse(text, this.vocab);
        if (ruleTopic(text, r) === 'off_topic') {
          parsed = { ...r, topic: 'off_topic' };
          parsedBy = 'rules';
          return done({ ...base(0), kind: 'off_topic', message: offTopicCopy(user.channel) });
        }
        if (!searchable(r)) {
          return done({ ...base(0), kind: 'clarify', question: COPY.vague, buttons: ['Food', 'Something to do', 'Outdoors', 'Event'] });
        }
        query = r;
        parsedBy = 'rules';
        notes.add(COPY.rulesOnly);
      }
    }
    parsed = query;

    if (query.topic === 'unsafe') return done({ ...base(0), kind: 'refused', message: COPY.unsafe, intent: query.intent });
    if (query.topic === 'off_topic') return done({ ...base(0), kind: 'off_topic', message: offTopicCopy(user.channel) });
    // 2. Clarify only if needed. The question shown is ours, never the model's words.
    if (query.clarify) {
      return done({ ...base(0), kind: 'clarify', question: COPY.vague, buttons: query.clarify.options.slice(0, 5), intent: query.intent });
    }

    // Limits typed into the Ask count even if the parse missed them (G3).
    query = withTypedLimits(query, text);
    // An age in the words, by the finder's own clock: a year of birth ("born 2008") is counted from it.
    // Only this one is spoken of: an age saved in a profile never is.
    const age = ageSaid(text, localParts(clock.now(), this.tz).year);
    if (age.years !== undefined) query = { ...query, ageYears: Math.min(age.years, query.ageYears ?? age.years) };
    // The Explore words (things to do, with kids, outdoors, free, late, sundowner) are read by rules,
    // whoever parsed the Ask: the model's prompt does not know them.
    query = withExploreWords(query, text);
    // A chip ("Cheaper") is the question before, asked again: its age and allergies come back through `held`.
    if (chip) query = { ...query, ageYears: age.years, allergies: allergySaid(text).allergens };
    parsed = query;
    const said = { ageYears: query.ageYears, allergies: query.allergies };
    // An age or an allergy said earlier in this talk still steers this search. It is not recorded a second time.
    query = withHeld(query, held);
    // A plan for drinks or a night out asks for bars and clubs, whatever the words say.
    if (opts.planId && !wantsNightlife(query) && (await this.d.tools.places.planAsksNightlife?.(opts.planId))) query = { ...query, planNight: true } as PlanQuery;
    // Children who come along, with or without an age: bars are left out for them (mergeLimits), and it is said.
    const children = Boolean(query.filters?.kids && !kidsStayHome(text)) || age.child === true;
    const ageNote = age.child || (children && !(query.ageYears !== undefined && query.ageYears < 18)) ? (wantsNightlife(query) || namesBars(text) ? COPY.childAlong : undefined) : age.unsure ? ageOrPeople(age.years!) : query.ageYears !== undefined && query.ageYears < 18 ? COPY.under18 : undefined;
    if (ageNote) notes.add(ageNote);
    const limits = mergeLimits(user.limits, query, text);
    // The asker's saved food needs, when this answer is theirs alone; without them the search might find more.
    const withoutNeeds = mergeLimits({ ...user.limits, diet: [], allergies: [], noAlcohol: false }, query, text);
    const savedNeeds = savedNeedsOf(user, withoutNeeds, opts);
    if (savedNeeds.length) stats.withoutNeeds = withoutNeeds;
    const now = clock.now();
    // An Ask that can be said as the one Explore request is answered through find_things: it names a
    // time Explore has a window for, or it asks for things to do (then the request's default, now).
    // An Ask that names a venue keeps the older path (the request has no free-text field), and so
    // does one with no time or a longer one ("next week", "this month": Explore has no such window).
    const says = exploreWhen(query.when, now, this.tz);
    const explore: ExploreRun | undefined = !query.venueName && (says || query.kinds?.includes('activity')) ? { planId: opts.planId, noSource: 0 } : undefined;
    const window = resolveWindow(explore && !says ? { kind: 'now' } : query.when, now, this.tz);
    const areas = query.area ? (query.near ? this.near(query.area) : [query.area]) : [];
    emit({ type: 'understood', summary: understoodChips(query, window, limits) });

    // Answer cache.
    // ps30: an answer made before an advisory was raised or lifted (or before its day began) is never served.
    const advisoryVersion = await this.advisoryVersion();
    const cacheKey = this.answerKey(user, query, limits, window, explore, advisoryVersion, [savedNeeds, [...withoutNeeds.diet].sort(), [...withoutNeeds.allergies].sort(), [...(ageNote ? [ageNote] : children ? ['children'] : []), ...(rideToo ? [COPY.goingHome] : [])]]);
    const hit = this.answerCache.get(cacheKey);
    // ps30: whatever the answer came from (rules, model, parse cache), each saved option is checked again.
    const cachedAnswer = hit ? ({ ...hit, requestId, cached: true, cost: ledger.summary() } as FinderAnswer) : undefined;
    if (cachedAnswer) await this.advisoryOnCached(cachedAnswer, window);
    if (hit && cachedAnswer && !(cachedAnswer.kind === 'options' && cachedAnswer.options.length === 0)) {
      audit.write({ subjectId: requestId, userId: user.userId, actor: 'agent', action: 'finder.cache_hit', detail: { key: cacheKey } });
      // A live find whose source has opted out since is dropped, even from a cached answer.
      if (this.d.sourceAllowed && cachedAnswer.kind === 'options') {
        const keep: FinderOption[] = [];
        for (const o of cachedAnswer.options) {
          if (o.origin !== 'live') keep.push(o);
          else if ((await Promise.all(o.sources.map((s) => this.d.sourceAllowed!(s.url)))).every(Boolean)) keep.push(o);
        }
        cachedAnswer.options = keep;
      }
      if (cachedAnswer.kind === 'options' || cachedAnswer.kind === 'no_results') cachedAnswer.notes = [...new Set([...notes.list(), ...cachedAnswer.notes])];
      return done(cachedAnswer);
    }

    const candidates = new Map<string, Candidate>();
    const need = query.venueName ? 1 : 3;
    const goodCount = () => [...candidates.values()].filter((c) => c.good).length;
    const usableCount = () => candidates.size;
    const preview = () =>
      [...candidates.values()]
        .filter((c) => grounding.isGrounded(c.option))
        .sort((a, b) => Number(b.good) - Number(a.good) || b.score - a.score)
        .slice(0, user.channel === 'whatsapp' ? this.limits.maxOptions.whatsapp : 5)
        .map((c) => c.option);

    // 3. Level 1: our database.
    emit({ type: 'searching', step: 'ours' });
    // ps30: the older path (no find_things) asks the same question: is every area named left out that day?
    // ps30: the area the person named is judged alone, not its neighbours: it is hidden when staff hid it.
    const areaHidden = query.area ? await this.hiddenAreaFor([query.area], window) : undefined;
    // The other areas are searched: the named one is taken out of a "near" list. Nothing left on the older path: no search.
    const named = (query.area ?? '').toLowerCase();
    const others = areaHidden && query.near ? areas.filter((a) => a.toLowerCase() !== named) : areas;
    const searchAreas = areaHidden && explore && !others.length ? areas : others;
    if (!areaHidden || searchAreas.length) await this.level1(query, limits, window, searchAreas, user, candidates, grounding, stats, explore, requestId);
    // An area staff left out is not searched on the web or Instagram either: nothing is fetched or offered from it.
    const advisoryStop = Boolean(areaHidden) || explore?.reply?.empty?.reason === 'area_advisory';
    let levelReached: 1 | 2 | 3 = 1;
    audit.write({ subjectId: requestId, userId: user.userId, actor: 'agent', action: 'finder.level1', detail: { candidates: candidates.size, good: goodCount() } });
    if (candidates.size) emit({ type: 'options', level: 1, options: preview().map(withoutDietWord) });

    // 4. Escalate only if needed, and only if the person is still there.
    /** This person's no, or their going away, cut the search short: the answer is theirs alone, not kept for others. */
    let cut = opts.signal?.aborted ?? false;
    const stopped = async () => (cut ||= Boolean(await opts.stopWeb?.()));
    if (goodCount() < need && !advisoryStop && !opts.signal?.aborted && this.d.liveWeb !== false && !opts.rulesOnly) {
      if (opts.webOff) notes.add(COPY.webOff);
      else if (user.liveWebAllowed === false) notes.add(COPY.signInForLive);
      else if ((await this.quota.used(user.userId, 'live_asks')) >= this.limits.liveWebPerDay) ownLimit(COPY.liveLimitReached);
      else if (await stopped()) notes.add(COPY.webOff);
      else {
        const q = query;
        const step = await this.paidStep(user, this.est.level2, 'live_asks', ledger, async () => {
          // The live Ask is counted only once the money is booked; two at once cannot both slip under the cap.
          if (!(await this.quota.take(user.userId, 'live_asks', this.limits.liveWebPerDay))) return 'no_quota' as const;
          levelReached = 2;
          emit({ type: 'searching', step: 'web' });
          return await this.level2(requestId, user, q, limits, window, areas, candidates, grounding, ledger, stats);
        });
        if (!step.ok && step.why === 'month') ownLimit(COPY.monthlyLimitReached);
        else if (!step.ok) notes.add(COPY.budgetBreaker);
        else if (step.value === 'no_quota') ownLimit(COPY.liveLimitReached);
        else {
          if (step.value.slow) notes.add(COPY.sourcesSlow);
          if (step.value.readRecently) notes.add(COPY.readRecently);
          audit.write({ subjectId: requestId, userId: user.userId, actor: 'agent', action: 'finder.level2', detail: { candidates: candidates.size }, costUsd: ledger.byLevel(2) });
          emit({ type: 'options', level: 2, options: preview().map(withoutDietWord) });
        }
      }
    }

    let followUp: { via: 'push' | 'whatsapp'; notice: string } | undefined;
    // Gone during the web search: the deep search that might have followed is not run.
    if ((levelReached as number) === 2 && usableCount() < need && !advisoryStop && opts.signal?.aborted) theirsAlone ||= this.limits.deepPerDay > 0;
    else if ((levelReached as number) === 2 && usableCount() < need && !advisoryStop) {
      const allowed = this.limits.deepPerDay > 0 && user.signedIn && user.phoneVerified;
      const l3Quota = (await this.quota.used(user.userId, 'deep_asks')) < this.limits.deepPerDay;
      if (!allowed || !l3Quota) {
        // Who may not use it at all has answers of their own (answerKey); who used up today's share has not.
        if (allowed) theirsAlone = true;
        if (this.limits.deepPerDay > 0 && usableCount() === 0) notes.add(COPY.deepLimitReached);
      } else if (!(await stopped())) {
        const q = query;
        const step = await this.paidStep(user, this.est.level3, 'deep_asks', ledger, async () => {
          if (!(await this.quota.take(user.userId, 'deep_asks', this.limits.deepPerDay))) return false;
          levelReached = 3;
          followUp = {
            via: user.channel === 'whatsapp' ? 'whatsapp' : 'push',
            notice: "Checking Instagram and the web, I'll message you.",
          };
          await this.level3(requestId, user, q, limits, window, areas, candidates, grounding, ledger, stats);
          return true;
        });
        if (!step.ok && step.why === 'month') ownLimit(COPY.monthlyLimitReached);
        else if (!step.ok) notes.add(COPY.budgetBreaker);
        else if (!step.value) theirsAlone = true; // Their other question took the last one.
        else {
          audit.write({ subjectId: requestId, userId: user.userId, actor: 'agent', action: 'finder.level3', detail: { candidates: candidates.size }, costUsd: ledger.byLevel(3) });
          emit({ type: 'options', level: 3, options: preview().map(withoutDietWord) });
        }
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
    let pool = goodOnes.length >= need && goodOnes.length >= 3 ? goodOnes : grounded;
    // Tonight: events first, and no fitting event is left out for another kind, whatever its score.
    if (explore && window.explore?.window === 'tonight' && grounded.some((c) => c.option.kind !== 'event')) {
      pool = [...grounded.filter((c) => c.option.kind === 'event'), ...pool.filter((c) => c.option.kind !== 'event')];
    }
    const picked = pool.slice(0, max).map((c) => c.option);
    const searched = searchedLine(levelReached, stats.pagesRead);
    const leftOut = leftOutLine(stats.leftOut, limits);
    // No bar was asked for, and one was still left out because of the children: then that is said too.
    if (children && !ageNote && stats.forGrownUps) notes.add(COPY.childAlong);

    if (picked.length === 0) {
      // find_things came back empty: its closest things, and "I couldn't find ...".
      let closest = explore ? await this.exploreClosest(query, limits, user, grounding, explore) : await this.closest(query, limits, user, grounding);
      // ps30: a hidden area gets its reason first, whoever asked (a person or a Plan), with or without closest options.
      const exploreEmpty = explore?.reply?.empty;
      const advisorySentence = areaHidden?.sentence ?? (exploreEmpty?.reason === 'area_advisory' ? exploreEmpty.sentence : undefined);
      if (areaHidden) closest = closest.map((o) => ({ ...o, why: `${areaHidden.reason} · ${o.why}` }));
      if (!theirsAlone && !(await stopped())) await this.d.tools.queue.insert({ kind: 'demand', query: redactPII(text), structured: { ...query, ...said } as unknown as Record<string, unknown>, foundBy: requestId });
      // Is it the saved needs that left nothing? Our data is asked once more without them. Only yes or no is
      // kept: what that search finds is never shown. An area staff left out is its own reason.
      const needsWhy =
        savedNeeds.length > 0 && !advisorySentence && (stats.needsHid || (await this.foundWithout(requestId, query, withoutNeeds, window, searchAreas, user, explore)))
          ? savedNeeds
          : undefined;
      // A food need typed or saved: if places are there without it, they are not confirmed, not missing.
      const foodNeed = !advisorySentence && limits.diet.length + limits.allergies.length > 0;
      const unconfirmed =
        foodNeed && (Boolean(needsWhy) || (await this.foundWithout(requestId, query, { ...limits, diet: [], allergies: [] }, window, searchAreas, user, explore)));
      // A need is named only to who typed it, or to its owner alone: a Plan and a WhatsApp thread can be a group.
      const mayName =
        savedNeeds.length > 0 || (limits.diet.every((d) => withoutNeeds.diet.includes(d)) && limits.allergies.every((x) => withoutNeeds.allergies.includes(x)));
      const toCheck = unconfirmed ? await this.placesToCheck(requestId, query, limits, window, searchAreas, user, grounding, mayName, explore) : [];
      let message: string;
      if (advisorySentence) message = advisoryMessage(advisorySentence, closest, this.tz);
      else if (toCheck.length || (unconfirmed && !needsWhy)) {
        const what = ` for ${subjectOf(query)}${query.area ? ` in ${query.area}` : ''}${window.label ? ` ${window.label}` : ''}`;
        const head = needsWhy ? savedNeedsLine(needsWhy, what) : unconfirmedLine(mayName ? needWords(limits) : [], what, query.venueName);
        const tail = toCheckTail(toCheck, closest, (o) => optionName(o, this.tz), needsWhy);
        message = `${head}${tonightInstead(window)}${tail || ' Try another area or day.'}`;
      } else message = noResultsMessage(query, window, closest, this.tz, explore !== undefined, needsWhy);
      if (query.allergies?.length) notes.add(COPY.allergyUnknown);
      const answer: FinderAnswer = {
        ...base(levelReached),
        kind: 'no_results',
        intent: query.intent,
        message,
        closest,
        ...(toCheck.length ? { toCheck } : {}),
        ...(needsWhy ? { savedNeeds: needsWhy } : unconfirmed && savedNeeds.length ? { savedNeeds } : {}),
        notes: notes.list(),
        offerAlert: true,
        feedback: COPY.feedback,
        followUps: followUpsFor(query, 'no_results'),
        searched,
      };
      if (!cut && !theirsAlone) this.answerCache.set(cacheKey, answer, TTL.negative);
      return done(answer);
    }

    if (picked.every((o) => o.trust === 'unconfirmed')) {
      notes.add(
        picked.some((o) => o.level === 3)
          ? "I found this on Instagram, but haven't confirmed it yet. Check the link before you go."
          : "I found this online, but haven't confirmed it yet. Check the link before you go.",
      );
    }

    const answer: FinderAnswer = {
      ...base(levelReached),
      kind: 'options',
      intent: query.intent,
      // ps30: a hidden area's reason comes first, then the options from the other areas.
      intro: areaHidden ? `${areaHidden.sentence} ${introLine(query, window, picked.length, limits)}` : introLine(query, window, picked.length, limits),
      options: picked,
      notes: notes.list(),
      feedback: COPY.feedback,
      searched,
      leftOut,
      followUps: followUpsFor(query, 'options'),
      followUp,
    };
    const ttl = picked.some((o) => o.kind === 'event') ? TTL.answerEvents : TTL.answerPlaces;
    // Answers built while a breaker or the model was down are not cached: they are worse than usual.
    if (!cut && !theirsAlone && (parsedBy !== 'rules' || opts.previous || confidentRules)) this.answerCache.set(cacheKey, answer, ttl);
    return done(answer);
  }

  // ---------- steps ----------

  /** Do these words ask for a place or an event of some kind? An area or a time alone does not. */
  private asksForPlace(words: string): boolean {
    const r = ruleParse(words, this.vocab);
    return r.tags.length > 0 || r.categories.length > 0;
  }

  /**
   * A model call that failed still costs money when the host answered (bad JSON) or may have
   * (a timeout or network error): the answer's own cost, or the call's worst case, goes on the ledger.
   * A reply that was not JSON and came with no usage counts as possibly billed too (some adapters
   * call that "bad_json", others "http").
   */
  private billFailed(ledger: CostLedger, item: string, e: ModelError, worst: SpendLine[], level: 1 | 2 | 3) {
    if (e.response) ledger.addModel(item, e.response, level);
    else if (e.code === 'http' || e.code === 'bad_json') for (const l of worst) ledger.add(`${item}(failed)`, l.usd, level, l.service);
  }

  /**
   * One paid step: books the person's month and the company breakers first (all or nothing), runs
   * the step, then settles both with the real cost, even when the step throws.
   */
  private async paidStep<T>(
    user: UserContext,
    estimate: SpendLine[],
    meter: Meter,
    ledger: CostLedger,
    run: () => Promise<T>,
  ): Promise<{ ok: true; value: T } | { ok: false; why: 'month' | 'breaker' }> {
    const hold = await this.quota.reserveSpend(user.userId, meter, totalUsd(estimate), this.limits.monthlySpendUsd);
    if (!hold) return { ok: false, why: 'month' };
    const booked = await this.breaker.reserve(estimate).catch(async (e: unknown) => {
      await this.quota.settleSpend(hold, 0);
      throw e;
    });
    if (!booked) {
      await this.quota.settleSpend(hold, 0);
      return { ok: false, why: 'breaker' };
    }
    const mark = ledger.lines.length;
    try {
      return { ok: true, value: await run() };
    } finally {
      const actual = ledger.spendSince(mark);
      await this.breaker.settle(booked, actual);
      await this.quota.settleSpend(hold, totalUsd(actual));
    }
  }

  private async classify(user: UserContext, text: string, ledger: CostLedger): Promise<StructuredQuery> {
    const key = classifyKey(text);
    const { query, response } = await classifyRequest(this.d.model, text, {
      city: user.city,
      localDate: localDayKey(this.d.clock.now(), this.tz),
      channel: user.channel,
    });
    ledger.addModel('model:finder.classify', response, 1);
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
    stats?: ReqStats,
    run?: ExploreRun,
    requestId = '',
  ): Promise<void> {
    const { tools } = this.d;
    if (run) return this.findThings(requestId, q, limits, w, areas, user, out, grounding, stats, run);
    // Words that are not a search tag ("date idea") only order the results.
    const tags = q.tags.filter((t) => !SOFT_TAGS.includes(t));
    const wantsEvents = q.intent === 'event' || q.intent === 'business_event';
    if (wantsEvents && !q.venueName) {
      const res = await tools.events.search({
        city: user.city,
        from: w.from.toISOString(),
        to: w.to.toISOString(),
        categories: q.categories.length ? q.categories : undefined,
        tags: tags.length ? tags : undefined,
        areas: areas.length ? areas : undefined,
        nightlife: wantsNightlife(q),
      });
      for (const e of res.data) {
        grounding.addRecord(e.id);
        const venue = e.venueId ? await tools.places.get(e.venueId) : undefined;
        const c = this.eventCandidate(e, venue, q, limits, areas, 1, stats);
        if (c) out.set(e.id, c);
      }
      return;
    }
    if (wantsEvents && q.venueName) {
      // "What's on at X this weekend": events at that venue only.
      const named = (await tools.places.search({ city: user.city, nameContains: q.venueName })).data;
      // The venue may be a mall or an office block, which the search leaves out: the exact name wins.
      const venue =
        named.find((p) => normalise(p.name) === normalise(q.venueName!)) ??
        (await tools.places.findByName(user.city, q.venueName)) ??
        named[0];
      if (venue) {
        const res = await tools.events.search({ city: user.city, from: w.from.toISOString(), to: w.to.toISOString(), venueId: venue.id });
        for (const e of res.data) {
          grounding.addRecord(e.id);
          const c = this.eventCandidate(e, venue, { ...q, tags: [] }, limits, [], 1, stats);
          if (c) out.set(e.id, c);
        }
      }
      return;
    }
    // ps30: the window goes with the query, so every day of "next week" or "this month" is checked for advisories.
    const placeQuery: PlaceQuery & { window?: { from: string; to: string } } = {
      city: user.city,
      categories: q.categories.length ? q.categories : undefined,
      tags: tags.length && !q.venueName ? tags : undefined,
      areas: areas.length ? areas : undefined,
      nameContains: q.venueName,
      limits,
      nightlife: Boolean(q.venueName) || wantsNightlife(q),
      window: ((s) => ({ from: s.from.toISOString(), to: s.to.toISOString() }))(spanOf(w)),
    };
    const res = await tools.places.search(placeQuery);
    for (const p of res.data) {
      grounding.addRecord(p.id);
      const c = this.placeCandidate(p, q, limits, w, areas, 1, stats);
      if (c) out.set(p.id, c);
    }
  }

  /** Whether our data has anything for this Ask under these looser limits. The finds themselves are thrown away. */
  private async foundWithout(requestId: string, q: StructuredQuery, limits: HardLimits, w: Window, areas: string[], user: UserContext, run?: ExploreRun): Promise<boolean> {
    const found = new Map<string, Candidate>();
    await this.level1(q, limits, w, areas, user, found, new GroundingLedger(), undefined, run && { planId: run.planId, noSource: 0 }, requestId);
    return found.size > 0;
  }

  /**
   * Places that meet every limit of this Ask but a diet they do not list. A menu flagged for an allergy
   * is not unconfirmed, it is a no: allergies stay applied.
   */
  private async placesToCheck(
    requestId: string,
    q: StructuredQuery,
    limits: HardLimits,
    w: Window,
    areas: string[],
    user: UserContext,
    grounding: GroundingLedger,
    mayName: boolean,
    run?: ExploreRun,
  ): Promise<FinderOption[]> {
    if (!limits.diet.length) return [];
    const found = new Map<string, Candidate>();
    await this.level1(q, { ...limits, diet: [] }, w, areas, user, found, grounding, undefined, run && { planId: run.planId, noSource: 0 }, requestId);
    const max = user.channel === 'whatsapp' ? this.limits.maxOptions.whatsapp : 3;
    const out: FinderOption[] = [];
    for (const { option } of [...found.values()].sort((a, b) => b.score - a.score)) {
      if (out.length >= max) break;
      const place = option.kind === 'place' ? await this.d.tools.places.get(option.refId) : undefined;
      if (!place) continue;
      const missing = limits.diet.filter((d) => !checkPlace(place, { ...NO_LIMITS, diet: [d] }).ok);
      if (!missing.length) continue;
      const caution = mayName ? `${capital(missing.map((d) => d.replace('_', '-')).join(' and '))} not confirmed. Ask them first.` : 'Not confirmed for every diet. Ask them first.';
      out.push({ ...option, cautions: [caution, ...option.cautions] });
    }
    return out;
  }

  /**
   * Level 1 through `find_things`: the Ask as the one Explore request, one call, and every card that
   * comes back checked against the hard limits like any other record. A card with no source is
   * dropped here, whatever the tool sent.
   */
  private async findThings(
    requestId: string,
    q: StructuredQuery,
    limits: HardLimits,
    w: Window,
    areas: string[],
    user: UserContext,
    out: Map<string, Candidate>,
    grounding: GroundingLedger,
    stats: ReqStats | undefined,
    run: ExploreRun,
  ): Promise<void> {
    const { tools, clock, audit } = this.d;
    const request = toExploreRequest(q, clock.now(), this.tz, { city: user.city, planId: run.planId, areas });
    const reply = await tools.things.findThings(request, { limits, avoid: q.avoid });
    run.request = request;
    run.reply = reply;
    if (stats) stats.leftOut += reply.leftOut.hard_limit ?? 0;
    const { kept, dropped } = withSources(reply.cards);
    if (dropped) {
      run.noSource += dropped;
      audit.write({ subjectId: requestId, userId: user.userId, actor: 'system', action: 'finder.dropped_no_source', detail: { cards: dropped } });
    }
    audit.write({ subjectId: requestId, userId: user.userId, actor: 'agent', action: 'finder.find_things', detail: { window: request.window, kinds: request.kinds.join(','), cards: kept.length } });
    for (const card of kept) {
      const c = await this.cardCandidate(card, q, limits, w, areas, grounding, stats, run);
      if (c) out.set(card.id, c);
    }
  }

  /** One Explore card as a candidate: the record behind it is read again and checked against the hard limits. */
  private async cardCandidate(
    card: ExploreCard,
    q: StructuredQuery,
    limits: HardLimits,
    w: Window,
    areas: string[],
    grounding: GroundingLedger,
    stats: ReqStats | undefined,
    run: ExploreRun,
  ): Promise<Candidate | undefined> {
    const { tools } = this.d;
    let c: Candidate | undefined;
    if (card.kind === 'place') {
      const p = await tools.places.get(card.id);
      if (!p) return undefined;
      grounding.addRecord(p.id);
      c = this.placeCandidate(p, q, limits, w, areas, 1, stats);
    } else if (card.kind === 'event') {
      const e = await tools.events.get(card.id);
      if (!e) return undefined;
      grounding.addRecord(e.id);
      const venue = e.venueId ? await tools.places.get(e.venueId) : undefined;
      c = this.eventCandidate(e, venue, q, limits, areas, 1, stats);
      // ps30: the event record read again carries no notices; the caution comes from the advisory check.
      if (c) c = await this.withEventNotices(c, e, w);
    } else {
      grounding.addRecord(card.id);
      c = this.thingCandidate(card, q, limits, areas, stats);
    }
    if (!c) return undefined;
    // The sources shown are the card's own: the ones find_things stood behind.
    c.option.sources = card.sources.map((s) => ({ url: s.link, label: s.name, seenAt: s.checkedAt }));
    // A personal reason is for one person. Picks for a Plan never carry one.
    const reason = run.planId ? undefined : card.reasons[0]?.sentence;
    if (reason) c.option.why = `${reason} · ${c.option.why}`;
    return c;
  }

  /** A thing to do. The card is all we hold about it, so the hard limits are checked on the card. */
  private thingCandidate(card: ExploreCard, q: StructuredQuery, limits: HardLimits, areas: string[], stats?: ReqStats): Candidate | undefined {
    if (isRefused({ kind: 'activity', title: card.title, category: card.category, subcategory: card.subtitle }, q.avoid)) return undefined;
    const price = card.price?.currency === 'KES' ? card.price.amount : undefined;
    const ageMin = ageFromFlags(card.flags);
    const over = limits.budgetMaxKes !== undefined && price !== undefined && price > limits.budgetMaxKes;
    const young = limits.ageYears !== undefined && ageMin !== undefined && limits.ageYears < ageMin;
    const under18 = limits.ageYears !== undefined && limits.ageYears < 18;
    if (over || young || ((limits.noAlcohol || under18) && card.flags.includes(ALCOHOL_FLAG))) {
      if (stats) stats.leftOut++;
      return undefined;
    }
    const cautions = [...card.flags, ...limits.allergies.map(allergyCaution)];
    if (limits.budgetMaxKes !== undefined && price === undefined) cautions.push('Price not listed.');
    // The card holds an area name, not an id, so a no-go area is never confirmed met here.
    if ((limits.cantTravelAreaIds ?? []).length > 0) cautions.push(AREA_NOT_CONFIRMED);
    const now = this.d.clock.now();
    const checkedAt = card.sources.map((s) => s.checkedAt).sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] ?? now.toISOString();
    const fresh = now.getTime() - new Date(checkedAt).getTime() <= PLACE_FRESH_MS;
    const trust = card.trust.toLowerCase() as TrustLabel;
    const confidence = CARD_CONFIDENCE[trust];
    const kindFit = !q.thingKinds?.length || (q.thingKinds as string[]).includes(card.category ?? '') ? 1 : 0.5;
    const score = 0.35 * kindFit + 0.2 * 0.6 + 0.2 * confidence + 0.15 * (fresh ? 1 : 0) + 0.1 * areaFit(card.area ?? '', q.area, areas);
    const actions: OptionAction[] = [{ kind: 'plan_this' }];
    if (card.area) actions.push({ kind: 'directions', url: this.d.tools.maps.directionsUrl(card.title, card.area) });
    actions.push({ kind: 'save' });
    const option: FinderOption = {
      refId: card.id,
      origin: 'database',
      // The answer has no kind of its own for a thing to do yet (finder/answer.ts): it goes out as a
      // place, and its category (one of the ten thing kinds) says what it is.
      kind: 'place',
      title: card.title,
      category: card.category,
      subtitle: card.subtitle,
      area: card.area,
      priceFromKes: price,
      why: [card.area, price === 0 ? 'free' : priceText(price, 'place'), card.timeLine ? card.timeLine[0]!.toLowerCase() + card.timeLine.slice(1) : undefined].filter(Boolean).join(' · '),
      trust,
      trustLabel: trustLabel(trust),
      confidence,
      // A thing's date is when its source file or import listed it: nobody checked it.
      freshness: seenFreshness(checkedAt),
      sources: [],
      ...((ageMin ?? 0) >= 18 || card.flags.includes(ALCOHOL_FLAG) ? { grownUps: true as const } : {}),
      ...(isForEating(card.category, [card.title, card.subtitle]) ? { eats: true as const } : {}),
      cautions,
      actions,
      level: 1,
    };
    return { option, score, good: confidence >= GOOD_CONFIDENCE && fresh && trust !== 'unconfirmed' };
  }

  /** The closest things `find_things` sent with an empty reply, checked like any card. The best two. */
  private async exploreClosest(q: StructuredQuery, limits: HardLimits, user: UserContext, grounding: GroundingLedger, run: ExploreRun): Promise<FinderOption[]> {
    const empty = run.reply?.empty;
    // A reply that had cards, none of which passed our own checks, has no closest list of its own.
    if (!empty) return this.closest(q, limits, user, grounding);
    const now = this.d.clock.now();
    const wide: Window = { from: startOfLocalDay(now, this.tz), to: new Date(now.getTime() + 14 * DAY), checkHours: false, label: '' };
    const { kept, dropped } = withSources(empty.closest);
    run.noSource += dropped;
    const out: Candidate[] = [];
    for (const card of kept) {
      const c = await this.cardCandidate(card, { ...q, area: undefined }, limits, wide, [], grounding, undefined, run);
      if (c) out.push(c);
    }
    return out
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map((c) => c.option);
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
    stats: ReqStats,
  ): Promise<{ slow: boolean; readRecently: boolean }> {
    const { tools } = this.d;
    const query = webQuery(q, user.city);
    let results = this.searchCache.get(query);
    if (!results) {
      let r;
      try {
        r = await tools.web.search({ query, count: 5, country: 'KE' });
      } catch {
        // Search is down or rate limited: answer from what we have. The call may still be billed,
        // so the search line's worst case is booked.
        for (const l of this.est.level2.filter((x) => x.service === 'search')) ledger.add('tool:web.search(failed)', l.usd, 2, 'search');
        return { slow: true, readRecently: false };
      }
      ledger.add('tool:web.search', r.costUsd, 2, 'search');
      results = r.data.map((x) => ({ title: x.title, url: x.url }));
      this.searchCache.set(query, results, TTL.search);
    }
    const urls = results.slice(0, this.limits.pagesPerRequest).map((r) => r.url);
    const perPageTimeout = Math.floor(this.limits.wallClockMs.level2 / Math.max(1, urls.length));
    let slow = false;
    let readRecently = false;
    const finds = new Map<string, LiveFind>();

    for (const url of urls) {
      // Takedowns and opt-outs win over every cache (hard rule 1).
      if (this.d.sourceAllowed && !(await this.d.sourceAllowed(url))) continue;
      let cached = this.extractCache.get(url);
      if (!cached) {
        let page: ExtractedPage;
        try {
          const r = await tools.pages.fetch(url, { timeoutMs: perPageTimeout });
          ledger.add('tool:pages.fetch', r.costUsd, 2, 'pages');
          page = r.data;
          stats.pagesRead++;
        } catch (e) {
          // Read less than an hour ago by another of our jobs, so not asked for: not the site's slowness.
          if (e instanceof LiveToolError && e.code === 'read_recently') readRecently = true;
          else slow = true;
          continue;
        }
        try {
          const result = await extractFromText(this.d.model, url, `${page.title}\n${page.markdown}`, { city: user.city });
          if (result.response) ledger.addModel('model:finder.extract', result.response, 2);
          cached = { result: { ...result, response: undefined }, page: { sourceType: page.sourceType }, readAt: this.d.clock.now().toISOString() };
          this.extractCache.set(url, cached, TTL.page);
        } catch (e) {
          if (!(e instanceof ModelError)) throw e;
          this.billFailed(ledger, 'model:finder.extract', e, this.est.extract, 2);
          slow = true;
          continue;
        }
      }
      this.noteExtraction(requestId, user, url, cached.result);
      grounding.addFetched(url, cached.result.cleanedText);
      for (const item of cached.result.items) addFind(finds, item, { url, sourceType: cached.page.sourceType, seenAt: cached.readAt }, 2);
    }
    await this.absorbFinds(requestId, user, q, limits, w, areas, finds, out, grounding, stats);
    return { slow, readRecently };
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
    stats: ReqStats,
  ): Promise<void> {
    const { tools } = this.d;
    const query = q.venueName ?? [...q.tags.map((t) => t.replace(/_/g, ' ')), q.area].filter(Boolean).join(' ');
    const r = await tools.social.search({ query, city: user.city, maxPosts: 10 });
    ledger.add('tool:social.search', r.costUsd, 3, 'social');
    const finds = new Map<string, LiveFind>();
    for (const post of r.data) {
      const text = postText(post);
      let result: ExtractResult;
      try {
        result = await extractFromText(this.d.model, post.url, text, { city: user.city, postedAt: post.postedAt });
      } catch (e) {
        if (!(e instanceof ModelError)) throw e;
        this.billFailed(ledger, 'model:finder.extract', e, this.est.extract, 3);
        continue;
      }
      if (result.response) ledger.addModel('model:finder.extract', result.response, 3);
      this.noteExtraction(requestId, user, post.url, result);
      grounding.addFetched(post.url, result.cleanedText);
      for (const item of result.items) addFind(finds, item, { url: post.url, sourceType: 'social', seenAt: post.postedAt }, 3);
    }
    await this.absorbFinds(requestId, user, q, limits, w, areas, finds, out, grounding, stats);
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
    stats: ReqStats,
  ): Promise<void> {
    const { tools } = this.d;
    for (const f of finds.values()) {
      const words = [f.item.name, f.item.venueName ?? '', ...f.item.tags].join(' ').replace(/_/g, ' ');
      // Casinos, betting shops and strip clubs are not in the app: not shown, and not sent on as a find.
      if (KEPT_OUT_FIND.test(words)) continue;
      // A bar or a club nobody asked for is not offered from the web either. An event goes by what it is, as
      // in our own list, not by where: axe throwing at a bar answers "axe throwing".
      const night = nightKindOf(f.item.name, f.item.tags);
      if (!q.venueName && !wantsNightlife(q) && night) continue;
      // Nor is anything of a kind the person refused.
      if (!q.venueName && isRefused({ kind: f.item.kind, title: f.item.name, category: night, tags: f.item.tags }, q.avoid)) continue;
      if (f.item.kind === 'place') {
        const known = await tools.places.findByName(user.city, f.item.name);
        if (known) {
          if (!q.venueName && !wantsNightlife(q) && known.alcoholFocus) continue;
          // Our search knows which menus are flagged for an allergy; the record on its own does not say.
          if (limits.allergies.length && !(await this.passesSearch(known, limits, user))) continue;
          grounding.addRecord(known.id);
          // ps30: a known place a live find led to is a suggestion too: left out when its area is.
          if (!out.has(known.id) && (await this.advisoryFor({ refId: known.id, origin: 'database', kind: 'place', area: known.area }, w)).allowed) {
            const c = this.placeCandidate(known, q, limits, w, areas, f.level, stats);
            if (c) out.set(known.id, c);
            else if (stats.withoutNeeds && this.placeCandidate(known, q, stats.withoutNeeds, w, areas, f.level)) stats.needsHid = true;
          }
          continue;
        }
      } else if (f.item.start) {
        const known = await tools.events.findByTitle(user.city, f.item.name, f.item.start.slice(0, 10));
        if (known) {
          grounding.addRecord(known.id);
          if (!out.has(known.id) && (await this.advisoryFor({ refId: known.id, origin: 'database', kind: 'event', area: known.area, startsAt: known.start }, w)).allowed) {
            const venue = known.venueId ? await tools.places.get(known.venueId) : undefined;
            let c = this.eventCandidate(known, venue, q, limits, areas, f.level, stats);
            if (c) c = await this.withEventNotices(c, known, w);
            if (c) out.set(known.id, c);
          }
          continue;
        }
      }
      const venue = f.item.venueName ? await tools.places.findByName(user.city, f.item.venueName) : undefined;
      // ps30: a find in an area staff left out is dropped (it is not even sent to the queue as a find).
      const liveArea = f.item.area ?? venue?.area;
      if (liveArea || venue) {
        const r = await this.advisoryFor(
          venue && !f.item.area ? { refId: venue.id, origin: 'database', kind: 'place', area: venue.area } : { refId: `live:${f.key}`, origin: 'live', kind: f.item.kind, area: liveArea, startsAt: f.item.start },
          w,
        );
        if (!r.allowed) continue;
        f.notices = r.notices;
      }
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
      else if (stats.withoutNeeds && this.liveCandidate(f, venue, conf, q, stats.withoutNeeds, w, areas)) stats.needsHid = true;
    }
  }

  // ---------- candidates ----------

  private placeCandidate(p: Place, q: StructuredQuery, limits: HardLimits, w: Window, areas: string[], level: 1 | 2 | 3, stats?: ReqStats): Candidate | undefined {
    // Not counted as "left out for your needs": it was never an option.
    if (isEveryday(p)) return undefined;
    // Not open yet: no suggestion either. Only someone who names the place gets it, with its notice.
    if (isNotOpenYet(p) && !q.venueName) return undefined;
    if (!q.venueName && isRefused({ ...p, kind: 'place', title: p.name }, q.avoid)) return undefined;
    const check = checkPlace(p, limits);
    if (!check.ok) {
      if (stats) stats.leftOut++;
      if (stats && onlyForGrownUps(check.reasons)) stats.forGrownUps = true;
      return undefined;
    }
    // Somebody under 18 who asks for cocktails is not sent to a food place for its cocktails.
    const under18 = limits.ageYears !== undefined && limits.ageYears < 18;
    if (under18 && q.tags.some((t) => isAlcoholTag(t) && p.tags.includes(t))) {
      if (stats) {
        stats.leftOut++;
        stats.forGrownUps = true;
      }
      return undefined;
    }
    const shown = under18 ? p.tags.filter((t) => !isAlcoholTag(t)) : p.tags;
    for (const n of p.notices ?? []) check.cautions.push(n);
    if (q.partySize && q.partySize >= 10 && (p.capacity === undefined || p.capacity < q.partySize)) return undefined;
    // Unknown hours are not "closed" (decision #8): the place stays, with a caution.
    if (w.checkHours && hoursKnown(p.hours, w.from, w.to, this.tz) && !placeOpenIn(p, w, this.tz)) return undefined;
    if (w.checkHours && !hoursKnown(p.hours, w.from, w.to, this.tz)) check.cautions.push('Opening hours not confirmed.');
    const now = this.d.clock.now();
    const fresh = now.getTime() - new Date(p.checkedAt).getTime() <= PLACE_FRESH_MS;
    const tagFit = q.tags.length ? q.tags.filter((t) => p.tags.includes(t)).length / q.tags.length : 1;
    const score = 0.35 * tagFit + 0.2 * ((p.rating ?? 3) / 5) + 0.2 * p.confidence + 0.15 * (fresh ? 1 : 0) + 0.1 * areaFit(p.area, q.area, areas);
    const option: FinderOption = {
      refId: p.id,
      origin: 'database',
      kind: 'place',
      title: p.name,
      category: p.category,
      subtitle: p.subcategory ?? (shown[0] ? tagLabel(shown[0]) : undefined),
      area: p.area,
      priceFromKes: p.avgSpendKes,
      why: placeWhy(p, q, limits, w, this.tz, now),
      trust: p.trust,
      trustLabel: trustLabel(p.trust),
      confidence: p.confidence,
      freshness: p.verifiedAt === null ? seenFreshness(p.checkedAt) : { checkedAt: p.verifiedAt ?? p.checkedAt, label: freshnessLabel(p.verifiedAt ?? p.checkedAt, now) },
      sources: p.sources,
      ...(forGrownUps({ place: p }) ? { grownUps: true as const } : {}),
      ...(isForEating(p.category, [p.subcategory, p.name, ...p.tags]) ? { eats: true as const } : {}),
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
    stats?: ReqStats,
  ): Candidate | undefined {
    if (!q.venueName && (isRefused({ ...e, kind: 'event' }, q.avoid) || (venue && isRefused({ ...venue, kind: 'place', title: venue.name }, q.avoid)))) return undefined;
    const check = checkEvent(e, limits, venue);
    if (!check.ok) {
      // Cancelled and sold-out events are not "left out for your needs".
      if (stats && e.status === 'scheduled') stats.leftOut++;
      if (stats && onlyForGrownUps(check.reasons)) stats.forGrownUps = true;
      return undefined;
    }
    // ps30: a warned area's message shows on its events, with or without a venue.
    for (const n of [...(e.notices ?? []), ...(venue?.notices ?? [])]) if (!check.cautions.includes(n)) check.cautions.push(n);
    const now = this.d.clock.now();
    const fresh = now.getTime() - new Date(e.checkedAt).getTime() <= EVENT_FRESH_MS;
    const unchecked = staleEventCaution(e, now);
    if (unchecked) check.cautions.push(unchecked);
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
      category: e.category,
      subtitle: e.tags[0] ? tagLabel(e.tags[0]) : undefined,
      venueName: e.venueName || undefined,
      area: e.area,
      startsAt: e.start,
      priceFromKes: e.priceMinKes,
      why: eventWhy(e.tags, q, e.start, e.venueName, e.area, e.priceMinKes, this.tz),
      trust: e.trust,
      trustLabel: trustLabel(e.trust),
      confidence: e.confidence,
      freshness: e.verifiedAt === null ? seenFreshness(e.checkedAt) : { checkedAt: e.verifiedAt ?? e.checkedAt, label: freshnessLabel(e.verifiedAt ?? e.checkedAt, now) },
      sources: e.sources,
      ...(forGrownUps({ event: e, venue }) ? { grownUps: true as const } : {}),
      ...(isForEating(e.category, [e.title, ...e.tags]) || venue?.category === 'food' ? { eats: true as const } : {}),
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
    const drinksy = /\b(bar|pub|club|lounge|wine|beer|cocktails?|whisk(?:e)?y|brew\w*|party|night|rave|shots|tavern|happy.?hour)\b/i.test([it.name, it.venueName ?? '', ...it.tags].join(' ').replace(/_/g, ' '));
    if (limits.noAlcohol && (venue?.alcoholFocus || drinksy)) return undefined;
    // An age the page does not state is not a yes for someone under 18.
    if (limits.ageYears !== undefined && limits.ageYears < 18 && it.ageMin === undefined && (it.kind === 'event' || drinksy || venue?.alcoholFocus)) return undefined;
    if (limits.ageYears !== undefined && limits.ageYears < 18 && it.kind === 'place' && nightKindOf(it.name, it.tags)) return undefined;
    // A sushi bar for somebody who cannot have fish: its kind says what it serves.
    if (limits.allergies.some((a) => servesAllergen([it.name, it.venueName ?? '', ...it.tags], a))) return undefined;
    const price = it.kind === 'event' ? it.priceMinKes : (it.avgSpendKes ?? it.priceMinKes);
    if (limits.budgetMaxKes !== undefined && price !== undefined && price > limits.budgetMaxKes) return undefined;
    if (limits.budgetMaxKes !== undefined && price === undefined) cautions.push('Price not listed.');
    if (limits.ageYears !== undefined && it.ageMin !== undefined && limits.ageYears < it.ageMin) return undefined;
    // A live find has an area name at most: the venue's record (when matched) can say it is a no-go area.
    if ((limits.cantTravelAreaIds ?? []).length > 0) {
      if (venue?.areaId !== undefined && limits.cantTravelAreaIds!.includes(venue.areaId)) return undefined;
      if (venue?.areaId === undefined) cautions.push(AREA_NOT_CONFIRMED);
    }
    if (areas.length) {
      if (area && !areas.some((a) => a.toLowerCase() === area.toLowerCase())) return undefined;
      if (!area) cautions.push('Area not confirmed.');
    }
    if (it.kind === 'event') {
      if (!it.start) return undefined;
      const t = new Date(it.start).getTime();
      if (Number.isNaN(t) || t < w.from.getTime() - 4 * HOUR || t > w.to.getTime()) return undefined;
    }
    for (const a of limits.allergies) cautions.push(allergyCaution(a));
    for (const n of f.notices ?? []) cautions.push(n);

    const trust = liveTrust(f);
    const now = this.d.clock.now();
    // Its facts may come from any of its pages, so the option is as old as the oldest of them.
    const seenAt = f.sources.map((s) => s.seenAt).reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a));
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
      venueName: it.kind === 'event' ? (it.venueName ?? venue?.name) : undefined,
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
      ...((it.ageMin ?? 0) >= 18 || drinksy || venue?.alcoholFocus || nightKindOf(it.name, it.tags) ? { grownUps: true as const } : {}),
      ...(isForEating(venue?.category, [it.name, ...it.tags]) || (it.kind === 'place' && q.categories.includes('food')) ? { eats: true as const } : {}),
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
    if (!q.tags.length && !q.venueName && !q.categories.length) return [];
    await this.level1(relaxed, limits, wide, [], user, out, grounding);
    return [...out.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map((c) => c.option);
  }

  // ---------- area advisories (ps30) ----------

  /** The advisory set's version for the answer-cache key. Empty with no hook; unique (never a hit) when the read fails. */
  private async advisoryVersion(): Promise<string> {
    if (!this.hooks.advisoryVersion) return '';
    try {
      return await this.hooks.advisoryVersion();
    } catch {
      return `unread:${this.d.clock.now().getTime()}:${Math.random()}`;
    }
  }

  /** One option or find, checked at the outing's days. A failed check lets it through (the API logs the failure). */
  private async passesSearch(p: Place, limits: HardLimits, user: UserContext): Promise<boolean> {
    const only: HardLimits = { ...NO_LIMITS, allergies: limits.allergies };
    return (await this.d.tools.places.search({ city: user.city, nameContains: p.name, limits: only, nightlife: true })).data.some((x) => x.id === p.id);
  }

  private async advisoryFor(t: AdvisoryTarget, w: AdvisorySpan): Promise<{ allowed: boolean; notices: string[] }> {
    if (!this.hooks.optionAllowed) return { allowed: true, notices: [] };
    try {
      return await this.hooks.optionAllowed(t, spanOf(w));
    } catch {
      return { allowed: true, notices: [] };
    }
  }

  /** An event's warned-area notices become cautions on its option, once (a venue's own note is not shown twice). */
  private async withEventNotices(c: Candidate, e: TonightEvent, w: AdvisorySpan): Promise<Candidate | undefined> {
    const r = await this.advisoryFor({ refId: e.id, origin: 'database', kind: 'event', area: e.area, startsAt: e.start }, w);
    if (!r.allowed) return undefined;
    for (const n of r.notices) if (!c.option.cautions.includes(n)) c.option.cautions.push(n);
    return c;
  }

  private async hiddenAreaFor(areas: string[], w: AdvisorySpan): Promise<{ sentence: string; reason: string } | undefined> {
    if (!this.hooks.hiddenArea) return undefined;
    try {
      return await this.hooks.hiddenArea(areas, spanOf(w));
    } catch {
      return undefined;
    }
  }

  /** A saved answer, checked again: hidden areas' options go (whoever found them), a warned one gets its note back. */
  private async advisoryOnCached(a: FinderAnswer, w: Window): Promise<void> {
    if (!this.hooks.optionAllowed || (a.kind !== 'options' && a.kind !== 'no_results')) return;
    const recheck = async (list: FinderOption[]): Promise<FinderOption[]> => {
      const keep: FinderOption[] = [];
      for (const o of list) {
        const r = await this.advisoryFor({ refId: o.refId, origin: o.origin, kind: o.kind, area: o.area, startsAt: o.startsAt }, w);
        if (!r.allowed) continue;
        keep.push(r.notices.every((n) => o.cautions.includes(n)) ? o : { ...o, cautions: [...new Set([...o.cautions, ...r.notices])] });
      }
      return keep;
    };
    if (a.kind === 'options') a.options = await recheck(a.options);
    else {
      a.closest = await recheck(a.closest);
      if (a.toCheck) a.toCheck = await recheck(a.toCheck);
    }
  }

  private answerKey(user: UserContext, q: StructuredQuery, l: HardLimits, w: Window, run?: ExploreRun, advisories = '', needs: string[][] = []): string {
    return JSON.stringify([
      advisories,
      // Which needs were saved and which typed: an answer may name them only to who typed or saved them.
      needs,
      // The Explore words, and whose picks these are: a Plan's answer is never one person's.
      run ? [q.kinds ?? [], q.thingKinds ?? [], q.filters?.kids ?? false, q.filters?.setting ?? '', q.filters?.free ?? false, q.nearMe ?? false, run.planId ?? ''] : 0,
      user.city,
      user.channel === 'whatsapp' ? 'wa' : 'app',
      // Made without the web for somebody signed out: not the answer for a member.
      user.liveWebAllowed !== false,
      q.intent,
      (q as PlanQuery).planNight ?? false,
      q.categories,
      [...(q.avoid ?? [])].sort(),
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
      [...(l.cantTravelAreaIds ?? [])].sort(),
      l.noAlcohol,
      l.ageYears ?? 'age?',
      user.signedIn && user.phoneVerified && this.limits.deepPerDay > 0,
    ]);
  }

  private async finish(
    user: UserContext,
    a: FinderAnswer,
    run: { parsedBy: RunMeta['parsedBy']; query?: StructuredQuery; ledger: CostLedger; t0: number; text: string },
  ): Promise<FinderAnswer> {
    // Each paid step already booked and settled its spend against the person's month (paidStep).
    const total = a.cost.totalUsd;
    const tokens = run.ledger.tokens();
    const tiers = [...new Set(run.ledger.lines.filter((l) => l.service === 'tier_s' || l.service === 'tier_l').map((l) => (l.service === 'tier_s' ? 'S' : 'L') as 'S' | 'L'))];
    a.meta = {
      parsedBy: run.parsedBy,
      query: run.query,
      tokensIn: tokens.in,
      tokensOut: tokens.out,
      toolCalls: run.ledger.lines.filter((l) => l.item.startsWith('tool:')).length,
      tiers,
      durationMs: Math.round(performance.now() - run.t0),
      spend: byService(run.ledger.spendSince(0)),
    };
    this.d.audit.write({
      subjectId: a.requestId,
      userId: user.userId,
      actor: 'agent',
      action: 'finder.answer',
      detail: { kind: a.kind, level: a.levelReached, options: a.kind === 'options' ? a.options.length : 0, cached: a.cached, parsedBy: run.parsedBy },
      costUsd: total,
    });
    return withGoodToKnow(plainCards(a), run.text);
  }
}

// ---------- helpers ----------

/** This question with what still holds from the ones before: the youngest age, and every allergy. */
function withHeld(q: StructuredQuery, held: Held): StructuredQuery {
  const ages = [q.ageYears, held.ageYears].filter((a): a is number => a !== undefined);
  return { ...q, ageYears: ages.length ? Math.min(...ages) : undefined, allergies: [...new Set([...(q.allergies ?? []), ...held.allergies])] };
}

function mergeLimits(user: HardLimits, q: StructuredQuery, text: string): HardLimits {
  const budgets = [user.budgetMaxKes, q.budgetMaxKes].filter((b): b is number => b !== undefined);
  return {
    ...user,
    diet: [...new Set([...user.diet, ...q.diet])],
    // Typed limits live in the query too, so a follow-up chip ("Cheaper") keeps them.
    allergies: [...new Set([...user.allergies, ...(q.allergies ?? []), ...allergiesFromText(text)])],
    noAlcohol: user.noAlcohol || (q.noAlcohol ?? false) || noAlcoholFromText(text),
    // Children come along: somebody in the group is under 18.
    ageYears: [user.ageYears, q.ageYears, q.filters?.kids && !kidsStayHome(text) ? 17 : undefined].filter((a): a is number => a !== undefined).sort((a, b) => a - b)[0],
    budgetMaxKes: budgets.length ? Math.min(...budgets) : undefined,
  };
}

/** Why places were left out: a budget is called a budget, and "needs" only when some are saved or typed. */
function leftOutLine(n: number, l: HardLimits): string | undefined {
  if (n <= 0) return undefined;
  const needs = l.diet.length + l.allergies.length + (l.cantTravelAreaIds?.length ?? 0) > 0 || l.noAlcohol === true || (l.ageYears !== undefined && l.ageYears < 18);
  const budget = l.budgetMaxKes !== undefined;
  const one = n === 1;
  const why = budget
    ? needs ? `that ${one ? "doesn't" : "don't"} fit your budget or needs` : `that ${one ? 'is' : 'are'} over your budget`
    : needs ? `that ${one ? "doesn't" : "don't"} fit your needs` : `that ${one ? "doesn't" : "don't"} fit this Ask`;
  return `Left out ${n} ${one ? 'place' : 'places'} ${why}.`;
}

/**
 * The food needs in the asker's profile that this Ask did not type itself, in plain words. Empty unless the
 * answer goes to that person alone: a Plan's answer is read by the group, and a WhatsApp thread can be a group.
 */
function savedNeedsOf(user: UserContext, typed: HardLimits, opts: AskOptions): string[] {
  if (!user.signedIn || opts.planId || (user.channel !== 'app' && user.channel !== 'web')) return [];
  const needs = [
    ...user.limits.diet.filter((d) => !typed.diet.includes(d)).map((d) => (d[0]!.toUpperCase() + d.slice(1)).replace(/_/g, '-')),
    ...user.limits.allergies.filter((a) => !typed.allergies.includes(a)).map((a) => `No ${foodName(a)}`),
  ];
  if (user.limits.noAlcohol && !typed.noAlcohol) needs.push('No alcohol');
  return needs;
}

/** The answer with no diet word of a listing beside the caution for the same food. */
function plainCards(a: FinderAnswer): FinderAnswer {
  if (a.kind === 'options') return { ...a, options: a.options.map(withoutDietWord) };
  if (a.kind === 'no_results') return { ...a, closest: a.closest.map(withoutDietWord), ...(a.toCheck ? { toCheck: a.toCheck.map(withoutDietWord) } : {}) };
  return a;
}

/** Was the age the only thing in the way of this place or event? */
const onlyForGrownUps = (reasons: string[]): boolean => reasons.length > 0 && reasons.every((r) => /^\d+\+/.test(r));

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "halal", "free of nuts": the food needs of an Ask as words after "confirmed". */
function needWords(l: HardLimits): string[] {
  return [...l.diet.map((d) => d.replace('_', '-')), ...l.allergies.map((a) => `free of ${foodName(a)}`)];
}

/** An option as it is named in a sentence: "Title (Area)", with its start time for an event. */
function optionName(o: FinderOption, tz: CityTime): string {
  return `${o.title}${o.startsAt ? ` (${fmtLocal(o.startsAt, tz)}, ${o.area})` : o.area ? ` (${o.area})` : ''}`;
}

/** Notes in the order they were added, each once. */
class NoteList {
  private items: string[] = [];
  add(n: string): void {
    if (!this.items.includes(n)) this.items.push(n);
  }
  list(): string[] {
    return [...this.items];
  }
}

/** "Afrobeats · Westlands · this weekend · under KSh 1,500 · vegetarian". Built from the parse, in code. */
function understoodChips(q: StructuredQuery, w: Window, l: HardLimits): string[] {
  const chips: string[] = [];
  if (q.venueName) chips.push(q.venueName);
  chips.push(...q.tags.map(tagLabel));
  if (!q.tags.length && !q.venueName && q.categories[0]) chips.push(q.categories[0][0]!.toUpperCase() + q.categories[0].slice(1));
  if (q.area) chips.push(q.near ? `Near ${q.area}` : q.area);
  if (w.label) chips.push(w.label[0]!.toUpperCase() + w.label.slice(1));
  if (l.budgetMaxKes !== undefined) chips.push(`Under ${formatKes(l.budgetMaxKes)}`);
  if (q.partySize) chips.push(`${q.partySize} people`);
  // Only the diets typed into this Ask: a profile limit is the person's own and is not echoed back.
  for (const d of q.diet) chips.push(d.replace('_', '-')[0]!.toUpperCase() + d.replace('_', '-').slice(1));
  return chips.slice(0, 8);
}

function searchedLine(level: 1 | 2 | 3, pages: number): string {
  if (level === 1) return 'Searched our places and events';
  const web = pages > 0 ? ` and ${pages} web ${pages === 1 ? 'page' : 'pages'}` : ' and the web';
  return `Searched our places and events${web}${level === 3 ? ', plus social posts' : ''}`;
}

function followUpsFor(q: StructuredQuery, kind: 'options' | 'no_results'): string[] {
  const out: string[] = [];
  if (kind === 'options' && (q.budgetMaxKes === undefined || q.budgetMaxKes > 500)) out.push(FOLLOW_UPS.cheaper);
  if (q.when?.kind !== 'tomorrow') out.push(FOLLOW_UPS.tomorrow);
  if (q.area) out.push(FOLLOW_UPS.anywhere);
  if (kind === 'no_results' && q.when?.kind !== 'this_weekend') out.push(FOLLOW_UPS.weekend);
  return out.slice(0, 3);
}

/** A follow-up chip, applied in code to the earlier query (no model call). Undefined when the text is not a chip. */
export function refine(prev: StructuredQuery, text: string): StructuredQuery | undefined {
  const t = text.trim().toLowerCase();
  // The chip, or the same thing said as a sentence.
  if (/^((something|anything|somewhere) )?cheaper( please)?[.!?]*$/.test(t)) {
    const budget = prev.budgetMaxKes !== undefined ? Math.max(300, Math.round((prev.budgetMaxKes * 0.7) / 100) * 100) : 1500;
    return { ...prev, budgetMaxKes: budget, clarify: undefined };
  }
  if (t === FOLLOW_UPS.tomorrow.toLowerCase()) return { ...prev, when: { kind: 'tomorrow', partOfDay: prev.when?.partOfDay }, clarify: undefined };
  if (t === FOLLOW_UPS.anywhere.toLowerCase()) return { ...prev, area: undefined, clarify: undefined };
  if (t === FOLLOW_UPS.weekend.toLowerCase()) return { ...prev, when: { kind: 'this_weekend' }, clarify: undefined };
  return undefined;
}

function areaFit(area: string, wanted: string | undefined, areas: string[]): number {
  if (!wanted) return 0.5;
  if (area.toLowerCase() === wanted.toLowerCase()) return 1;
  return areas.some((a) => a.toLowerCase() === area.toLowerCase()) ? 0.6 : 0;
}

/** Whether a place is open at any point inside the window. */
export function placeOpenIn(p: Place, w: Window, tz: CityTime): boolean {
  return openIn(p.hours, w.from, w.to, tz);
}

function clockWord(t: Date, tz: CityTime): string {
  const p = localParts(t, tz);
  return fmtClock(`${p.hour}:${p.minute}`);
}

/** "today", or "Fri". */
function dayWord(t: Date, now: Date, tz: CityTime): string {
  const a = localParts(t, tz);
  const b = localParts(now, tz);
  if (a.year === b.year && a.month === b.month && a.day === b.day) return 'today';
  const name = WEEKDAYS[a.weekday]!;
  return name.charAt(0).toUpperCase() + name.slice(1, 3);
}

export function placeWhy(p: Place, q: StructuredQuery, limits: HardLimits, w: Window, tz: CityTime, now: Date): string {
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
    // The stretch the window falls in: split hours, a special day and last night's late hours all count.
    const ahead = openStretches(p.hours, w.from, w.to, tz)
      .filter((s) => s.close.getTime() > now.getTime())
      .sort((a, b) => a.open.getTime() - b.open.getTime());
    if (ahead[0]) {
      const day = dayWord(ahead[0].open, now, tz);
      const ranges = ahead.filter((s) => dayWord(s.open, now, tz) === day).map((s) => `${clockWord(s.open, tz)} to ${clockWord(s.close, tz)}`);
      parts.push(`${hoursStale(p, now) ? 'usually open' : 'open'} ${day} ${ranges.join(' and ')}`);
    }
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
  if (q.categories[0]) return q.categories[0];
  if (q.thingKinds?.[0]) return q.thingKinds[0].replace(/_/g, ' ');
  return q.kinds?.includes('activity') ? 'things to do' : 'that';
}

/** Said when "today" was asked after the day half was over, and tonight was answered. */
function tonightInstead(w: Window): string {
  return w.explore?.answeredWithTonight ? ` It is after ${EXPLORE_TIME.night.from}, so I looked at tonight, not today.` : '';
}

function introLine(q: StructuredQuery, w: Window, n: number, l: HardLimits): string {
  const where = q.area ? (q.near ? ` near ${q.area}` : ` in ${q.area}`) : '';
  const when = w.label ? ` ${w.label}` : '';
  const budget = l.budgetMaxKes !== undefined ? ` under ${formatKes(l.budgetMaxKes)}` : '';
  return `Here ${n === 1 ? 'is 1 pick' : `are ${n} picks`} for ${subjectOf(q)}${where}${when}${budget}.${tonightInstead(w)}`;
}

/** ps30: the area is left out by staff. The reason and other areas come first (the sentence), then the closest things. */
function advisoryMessage(sentence: string, closest: FinderOption[], tz: CityTime): string {
  const list = closest.length
    ? ` Closest on our list: ${closest.map((o) => `${o.title}${o.startsAt ? ` (${fmtLocal(o.startsAt, tz)}, ${o.area})` : o.area ? ` (${o.area})` : ''}`).join(', or ')}.`
    : '';
  return `${sentence}${list}`;
}

/** `couldnt`: the Ask went through find_things and its reply was empty ("I couldn't find ..."). */
function noResultsMessage(q: StructuredQuery, w: Window, closest: FinderOption[], tz: CityTime, couldnt = false, savedNeeds?: string[]): string {
  const where = q.area ? ` in ${q.area}` : '';
  const when = w.label ? ` ${w.label}` : '';
  let m = savedNeeds ? `${savedNeedsLine(savedNeeds, ` for ${subjectOf(q)}${where}${when}`)}${tonightInstead(w)}` : couldnt ? `I couldn't find ${subjectOf(q)}${where}${when}.${tonightInstead(w)}` : `Nothing on our list yet for ${subjectOf(q)}${where}${when}.`;
  if (closest.length) {
    m += ` Closest on our list: ${closest
      .map((o) => `${o.title}${o.startsAt ? ` (${fmtLocal(o.startsAt, tz)}, ${o.area})` : o.area ? ` (${o.area})` : ''}`)
      .join(', or ')}.`;
  } else {
    m += savedNeeds ? ` ${savedNeedsNext(savedNeeds)}` : ' Try another area or day.';
  }
  return m;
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
