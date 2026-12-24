import { randomInt } from 'node:crypto';
import type { GatewayConfig } from '../config.js';
import type { FlowContext } from '../flows/context.js';
import { classify } from '../flows/scope-guard.js';
import { memberRefFor, type PhoneHash } from '../privacy/hash.js';
import type { OutboundMessage } from '../send/messages.js';
import type { SendResult } from '../send/sender.js';
import type { InboundEvent } from '../webhook/parse.js';
import { type BookingPort, type HandoffRequest } from './booking.js';
import { type MachineEnv, startSession, transition } from './machine.js';
import { NOTICE_VERSION, render, templateFor } from './messages.js';
import { decodePeopleTap, isPeopleTap, type PeopleTap } from './payload.js';
import { readConsentAnswer, readFriendText, readOrganiserText, readStart, type FriendReading } from './reader.js';
import { type SuggestionProvider } from './suggest.js';
import { PeopleStore } from './store.js';
import { dayKey, parseDayKey, readWhen, resolveWhen } from './time.js';
import { DEFAULT_PEOPLE_CONFIG, type Effect, type Input, type MessageKind, type OrganiserAction, type PeopleConfig, type Session } from './types.js';

type MessageEvent = Extract<InboundEvent, { kind: 'message' }>;

/**
 * What the people flow uses from the gateway. It has the sender (so every message goes through the
 * STOP list, consent, 24-hour window, budget, rate limit and idempotency key of the sender), the clock,
 * the hasher, the consent log and the Tilly events. It has no venue sender and no booking store: a plan
 * handed to booking goes through the `BookingPort`, which never takes a venue number.
 */
export type PeopleContext = Pick<FlowContext, 'cfg' | 'clock' | 'logger' | 'hasher' | 'consent' | 'optOut' | 'windows' | 'sender' | 'tilly' | 'venues'>;

export interface PeopleOptions {
  booking: BookingPort;
  suggestions: SuggestionProvider;
  config?: Partial<PeopleConfig>;
  /** Plans one organiser may start in 30 days (decision 36, B-5: 4). */
  plansPerMonth?: number;
  store?: PeopleStore;
  /** Staff paused Tilly's plans (the console's switches), read before each message and tick. Default: never. */
  paused?: () => boolean;
  /** Random numbers in [0,1) for join codes (tests pass a fixed one). */
  random?: () => number;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** A first name from the WhatsApp profile: one plain word, kept for the organiser's "who's in". */
export function plainFirstName(profileName: string | undefined): string | undefined {
  if (!profileName) return undefined;
  const first = profileName.trim().split(/\s+/)[0] ?? '';
  return /^[\p{L}][\p{L}'’-]{0,19}$/u.test(first) ? first : undefined;
}

export const TILLY_OFF = 'Tilly is off for now, so nothing in your plan has changed. Try again later, or carry on in the app:';

export class PeopleService {
  readonly store: PeopleStore;
  readonly cfg: PeopleConfig;
  private readonly plansPerMonth: number;
  private readonly rand: () => number;
  /** Sends the machine asked for and the cap refused, for tests and the admin count (counts only). */
  readonly counters = { capped: 0, handedOff: 0, refused: 0 };

  constructor(
    private readonly ctx: PeopleContext,
    private readonly o: PeopleOptions,
  ) {
    this.store = o.store ?? new PeopleStore();
    this.cfg = { ...DEFAULT_PEOPLE_CONFIG, ...o.config };
    this.plansPerMonth = o.plansPerMonth ?? 4;
    this.rand = o.random ?? (() => randomInt(0, 1_000_000) / 1_000_000);
  }

  private env(now = this.ctx.clock.now()): MachineEnv {
    return { now, tz: this.ctx.cfg.timeZone, cfg: this.cfg, suggest: (occasion, startsAt) => this.o.suggestions.suggest(occasion, startsAt) };
  }

  private newCode(): string {
    for (let i = 0; i < 20; i++) {
      let c = '';
      for (let j = 0; j < 6; j++) c += CODE_ALPHABET[Math.floor(this.rand() * CODE_ALPHABET.length)];
      if (!this.store.byCode(c)) return c;
    }
    throw new Error('could not make a join code');
  }

  private newId(): string {
    for (let i = 0; i < 20; i++) {
      let c = 'p';
      for (let j = 0; j < 9; j++) c += ID_ALPHABET[Math.floor(this.rand() * ID_ALPHABET.length)];
      if (!this.store.get(c)) return c;
    }
    throw new Error('could not make a session id');
  }

  /** The person said yes to Plansy's chat notice (C-WAC v1) and has not withdrawn it since. */
  hasChatConsent(who: PhoneHash): boolean {
    const r = this.ctx.consent.latest(who, 'wa_plan_updates');
    return Boolean(r?.granted && r.noticeVersion === NOTICE_VERSION);
  }

  // ---- Inbound -----------------------------------------------------------------------------------------

  /**
   * Handles one inbound message if it belongs to the 1:1 plan flow. Returns false (and has done nothing)
   * when it does not, so the gateway's own flows take it. STOP and START never come here.
   */
  async handle(ev: MessageEvent): Promise<boolean> {
    let who: PhoneHash;
    try {
      who = this.ctx.hasher.hash(ev.from);
    } catch {
      return false;
    }
    if (this.ctx.optOut.has(who)) return false; // after STOP only START is answered, by the gateway
    if (this.ctx.venues.byPhone(who)) return false; // venue numbers talk booking, not plans
    const c = ev.content;
    if (this.o.paused?.() && !this.saysNo(who, ev)) {
      if (!this.isOurs(who, ev)) return false;
      await this.sendLoose(who, { type: 'text', body: `${TILLY_OFF} ${this.ctx.cfg.appLinkBase}` }, `off:${ev.messageId}`, ev.messageId);
      return true;
    }
    if (c.type === 'button' || c.type === 'list') {
      if (!isPeopleTap(c.id)) return false;
      const tap = decodePeopleTap(c.id);
      if (!tap) {
        this.ctx.logger.warn('people.bad_tap', {});
        return true; // ours, but not valid: a stale or forged id. Nothing is sent.
      }
      return this.onTap(who, tap, ev);
    }
    if (c.type === 'image' || c.type === 'document' || c.type === 'other') return false;
    return this.onText(who, c.text, ev);
  }

  /** A no to the chat notice is always taken, paused or not. */
  private saysNo(who: PhoneHash, ev: MessageEvent): boolean {
    const c = ev.content;
    if (c.type === 'button' || c.type === 'list') return isPeopleTap(c.id) && decodePeopleTap(c.id)?.action === 'cn';
    return c.type === 'text' && this.store.currentFor(who)?.participants[who]?.consent === 'pending' && readConsentAnswer(c.text) === 'no';
  }

  /** Whether this flow would act on the message: a tap in one of the person's plans, JOIN for one of ours, a plan start, or words inside a plan. */
  private isOurs(who: PhoneHash, ev: MessageEvent): boolean {
    const c = ev.content;
    if (c.type === 'button' || c.type === 'list') {
      const tap = isPeopleTap(c.id) ? decodePeopleTap(c.id) : undefined;
      return Boolean(tap && this.store.get(tap.sessionId)?.participants[who]);
    }
    if (c.type !== 'text') return false;
    const intent = classify(c);
    if (intent.kind === 'join') return this.store.byCode(intent.code) !== undefined;
    if (intent.kind === 'claim') return false;
    return this.store.currentFor(who)?.participants[who]?.consent === 'yes' || readStart(c.text, this.ctx.clock.now(), this.ctx.cfg.timeZone).kind === 'start';
  }

  private async onText(who: PhoneHash, text: string, ev: MessageEvent): Promise<boolean> {
    const now = this.ctx.clock.now();
    const intent = classify(ev.content);
    // 1. JOIN <code> for one of our plans.
    if (intent.kind === 'join') {
      const s = this.store.byCode(intent.code);
      if (!s) return false; // the gateway's own plans (Huddle codes) and wrong codes
      // A friend's name is not kept: the organiser sees counts, not who. Only the organiser's own first name is kept (for "Wanjiru's dinner").
      await this.run(s, { type: 'join', from: who, hasChatConsent: this.hasChatConsent(who) });
      this.store.touch(who, s.id);
      return true;
    }
    if (intent.kind === 'claim') return false; // a venue's claim code is the gateway's

    const current = this.store.currentFor(who);
    // 2. A typed answer to the consent question.
    if (current && current.participants[who]?.consent === 'pending') {
      const answer = readConsentAnswer(text);
      // A start message while a question is open still counts as a new plan (below); anything else waits for the answer.
      if (answer) {
        await this.run(current, { type: 'consent', from: who, answer });
        return true;
      }
    }
    // 3. One message that starts a plan.
    const start = readStart(text, now, this.ctx.cfg.timeZone);
    // A person already in a plan who writes something like "let's plan the route" is not starting a new plan:
    // that needs an occasion, a day or a time.
    const clearStart = start.kind === 'start' && (!current || start.occasionNamed || start.when.day !== undefined || start.when.minutes !== undefined);
    if (start.kind === 'start' && clearStart) {
      await this.startPlan(who, start, ev, now);
      return true;
    }
    if (!current) return false;
    const p = current.participants[who]!;
    if (p.consent !== 'yes') return true; // asked, not answered: nothing else until they say yes
    // 4. The organiser answers "what day and time?".
    if (p.role === 'organiser' && current.status === 'needs_time') {
      const tz = this.ctx.cfg.timeZone;
      if (readOrganiserText(text, now, tz, current.occasion).kind === 'cancel') {
        await this.run(current, { type: 'organiser', from: who, action: { kind: 'cancel' } });
        return true;
      }
      const res = resolveWhen(readWhen(text, now, tz, current.occasion), now, tz, current.dayHint ? parseDayKey(current.dayHint) : undefined, this.cfg.minLeadMin);
      await this.run(current, res.ok ? { type: 'time', from: who, startsAt: res.at.toISOString() } : { type: 'time', from: who, ...(res.day ? { dayHint: dayKey(res.day) } : {}), problem: res.reason === 'past' ? 'past' : 'unreadable' });
      return true;
    }
    // 5. Typed words inside the plan.
    if (p.role === 'organiser') {
      const r = readOrganiserText(text, now, this.ctx.cfg.timeZone, current.occasion);
      const action = this.organiserActionFrom(r, current, who, now);
      if (action) {
        await this.run(current, action);
        return true;
      }
      // The decision prompt may not have reached them (their 24-hour window was closed at the cutoff, and there is
      // no template for it yet): anything they write while the plan waits for them gets the prompt now.
      if (current.status === 'deciding' && current.winnerId && (r.kind === 'other' || r.kind === 'status')) {
        await this.run(current, { type: 'ask_status', from: who }, 'decide');
        return true;
      }
      return this.friendLike(current, who, r as FriendReading);
    }
    return this.friendLike(current, who, readFriendText(text));
  }

  private organiserActionFrom(r: ReturnType<typeof readOrganiserText>, s: Session, who: PhoneHash, now: Date): Input | undefined {
    const org = (action: OrganiserAction): Input => ({ type: 'organiser', from: who, action });
    switch (r.kind) {
      case 'cancel':
      case 'lock_now':
      case 'book':
      case 'walk_in':
      case 'pick_another':
      case 'tilly_pick':
        return org({ kind: r.kind });
      case 'change_time': {
        const base = s.startsAt ? parseDayKey(dayKey(this.localDayOf(new Date(s.startsAt)))) : undefined;
        const res = resolveWhen(r.when, now, this.ctx.cfg.timeZone, base, this.cfg.minLeadMin);
        if (res.ok) return org({ kind: 'change_time', startsAt: res.at.toISOString() });
        return org({ kind: 'change_time', problem: res.reason === 'past' ? 'past' : 'unreadable' });
      }
      default:
        return undefined;
    }
  }

  private localDayOf(d: Date) {
    const [y, m, day] = new Intl.DateTimeFormat('en-CA', { timeZone: this.ctx.cfg.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).split('-').map(Number) as [number, number, number];
    return { y, m, d: day };
  }

  /** What a friend (or the organiser as a participant) typed that is not a command. */
  private async friendLike(s: Session, who: PhoneHash, r: FriendReading): Promise<boolean> {
    switch (r.kind) {
      case 'in':
        await this.run(s, { type: 'rsvp', from: who, answer: 'in' });
        return true;
      case 'out':
        await this.run(s, { type: 'rsvp', from: who, answer: 'out' });
        return true;
      case 'late':
        await this.run(s, { type: 'late', from: who });
        return true;
      case 'status':
        await this.run(s, { type: 'ask_status', from: who });
        return true;
      case 'number': {
        const opt = s.status === 'collecting' ? s.options[r.n - 1] : undefined;
        if (opt) await this.run(s, { type: 'vote', from: who, optionId: opt.id });
        return true;
      }
      case 'idea': {
        await this.run(s, { type: 'idea', from: who, name: r.name });
        return true;
      }
      case 'other': {
        // Unclear text: a short pointer, only if the person's budget has room (it keeps slots for "It's on" and the reminder).
        await this.run(s, { type: 'ask_status', from: who }, 'help');
        return true;
      }
    }
  }

  private async startPlan(who: PhoneHash, r: Extract<ReturnType<typeof readStart>, { kind: 'start' }>, ev: MessageEvent, now: Date): Promise<void> {
    const tz = this.ctx.cfg.timeZone;
    const since = new Date(now.getTime() - 30 * 24 * 3_600_000);
    if (this.store.organisedSince(who, since) >= this.plansPerMonth) {
      // The free plan allows 4 plans a month (decision 36, B-5). One plain line; nothing is kept.
      await this.sendLoose(who, { type: 'text', body: `You've started ${this.plansPerMonth} plans this month, the most on the free plan. You can plan in the app: ${this.ctx.cfg.appLinkBase}` }, `limit:${ev.messageId}`, ev.messageId);
      return;
    }
    const res = resolveWhen(r.when, now, tz, undefined, this.cfg.minLeadMin);
    const base = {
      id: this.newId(),
      code: this.newCode(),
      organiser: who,
      ...(plainFirstName(ev.profileName) ? { name: plainFirstName(ev.profileName)! } : {}),
      occasion: r.occasion,
      takeSuggestions: r.takeSuggestions,
      letTillyPick: r.letTillyPick,
      hasChatConsent: this.hasChatConsent(who),
    };
    const input = res.ok ? { ...base, startsAt: res.at.toISOString() } : { ...base, ...(res.day ? { dayHint: dayKey(res.day) } : {}) };
    const started = startSession(input, this.env(now));
    this.store.put(started.session);
    this.store.touch(who, started.session.id);
    await this.apply(started.session, started.effects, ev.messageId);
  }

  private async onTap(who: PhoneHash, t: PeopleTap, ev: MessageEvent): Promise<boolean> {
    const s = this.store.get(t.sessionId);
    const p = s?.participants[who];
    if (!s || !p) {
      // Not in this plan, or no such plan: a forged or stale id. Nothing is sent and nothing changes.
      this.counters.refused++;
      this.ctx.logger.warn('people.tap_refused', { why: s ? 'not_in_plan' : 'unknown_plan', from: who });
      return true;
    }
    this.store.touch(who, s.id);
    const org = (action: OrganiserAction): Input => ({ type: 'organiser', from: who, action });
    switch (t.action) {
      case 'cy':
      case 'cn':
        return this.run(s, { type: 'consent', from: who, answer: t.action === 'cy' ? 'yes' : 'no' }).then(() => true);
      case 'out':
        return this.run(s, { type: 'rsvp', from: who, answer: 'out' }).then(() => true);
      case 'back':
        return this.run(s, { type: 'rsvp', from: who, answer: 'in' }).then(() => true);
      case 'late':
        return this.run(s, { type: 'late', from: who }).then(() => true);
      case 'vote':
        return this.run(s, { type: 'vote', from: who, optionId: t.optionId }).then(() => true);
      case 'menu':
        return this.run(s, { type: 'ask_status', from: who }, 'vote').then(() => true);
      case 'book':
        return this.run(s, org({ kind: 'book' })).then(() => true);
      case 'walk':
        return this.run(s, org({ kind: 'walk_in' })).then(() => true);
      case 'other':
        return this.run(s, org({ kind: 'pick_another' })).then(() => true);
      case 'tilly':
        return this.run(s, org({ kind: 'tilly_pick' })).then(() => true);
      case 'cancel':
        return this.run(s, org({ kind: 'cancel' })).then(() => true);
      case 'lock':
        return this.run(s, org({ kind: 'lock_now' })).then(() => true);
      case 'pick':
        return this.run(s, org({ kind: 'choose', optionId: t.optionId })).then(() => true);
    }
    void ev;
  }

  // ---- Running the machine -------------------------------------------------------------------------------

  /**
   * One input through the machine, then its effects. `swap`: for an unclear message or a "Vote now" tap, send this kind
   * instead of the status answer the input would give (the machine only knows the input).
   */
  private async run(s: Session, input: Input, swap?: MessageKind): Promise<string | undefined> {
    const fresh = this.store.get(s.id) ?? s;
    const r = transition(fresh, input, this.env());
    if (r.refused) {
      this.counters.refused++;
      this.ctx.logger.info('people.refused', { reason: r.refused.reason, input: input.type });
    }
    if (r.session !== fresh || r.effects.length) this.store.put(r.session);
    const effects = swap ? r.effects.map((e) => (e.type === 'send' && e.kind === 'status' ? { ...e, kind: swap } : e)) : r.effects;
    await this.apply(r.session, effects);
    return r.refused?.reason;
  }

  /** Timers: ideas close, the cutoff, the automatic lock, reminders, the end of the night. Safe to run every minute. */
  async tick(): Promise<void> {
    if (this.o.paused?.()) return; // plans wait as they are; the next tick after the pause catches up
    for (const s of this.store.all()) {
      if (s.status === 'cancelled' || s.status === 'closed') continue;
      await this.run(s, { type: 'tick' });
    }
    const swept = this.store.sweep(this.ctx.clock.now());
    if (swept.plans || swept.names) this.ctx.logger.info('people.sweep', swept);
  }

  /** The person sent STOP (the gateway has recorded it): they get nothing more from any plan, and a plan they started ends. */
  async onStop(who: PhoneHash): Promise<void> {
    for (const s of this.store.sessionsOf(who)) await this.run(s, { type: 'stop', from: who });
  }

  /** The app or an operator acts for the organiser (the API's routes). Checked like a tap: only the organiser. */
  async organiserCommand(sessionId: string, by: PhoneHash, action: OrganiserAction): Promise<{ ok: true } | { ok: false; reason: string }> {
    const s = this.store.get(sessionId);
    if (!s) return { ok: false, reason: 'unknown_plan' };
    if (s.organiser !== by) return { ok: false, reason: 'not_organiser' };
    if (this.o.paused?.() && action.kind !== 'cancel') return { ok: false, reason: 'paused' };
    const refused = await this.run(s, { type: 'organiser', from: by, action });
    return refused ? { ok: false, reason: refused } : { ok: true };
  }

  async forget(who: PhoneHash): Promise<string[]> {
    return this.store.forget(who);
  }

  // ---- Effects -------------------------------------------------------------------------------------------

  private async apply(s: Session, effects: Effect[], replyTo?: string): Promise<void> {
    const now = this.ctx.clock.now();
    let handoffFailed = false;
    for (const e of effects) {
      switch (e.type) {
        case 'consent':
          this.ctx.consent.record({ subject: e.who, kind: 'wa_plan_updates', granted: e.answer === 'yes', source: 'whatsapp_reply', noticeVersion: NOTICE_VERSION, at: now });
          break;
        case 'member_event': {
          const ref = memberRefFor(e.who);
          const type = e.event;
          await this.ctx.tilly.memberEvent(type === 'joined' ? { type, planId: s.id, memberRef: ref, at: now } : type === 'cant_make_it' ? { type, planId: s.id, memberRef: ref, at: now } : type === 'back_in' ? { type, planId: s.id, memberRef: ref, at: now } : { type: 'running_late', planId: s.id, memberRef: ref, at: now });
          break;
        }
        case 'handoff': {
          const req: HandoffRequest = {
            sessionId: s.id,
            code: s.code,
            organiserRef: memberRefFor(e.organiser),
            placeName: e.optionName,
            slot: new Date(e.slot),
            partySize: e.handoff.partySize,
            occasion: s.occasion,
            requestedAt: now,
          };
          const r = await this.o.booking.handOff(req);
          if (r.ok) {
            this.counters.handedOff++;
            const live = this.store.get(s.id)!;
            if (live.handoff) live.handoff.ref = r.ref;
          } else {
            handoffFailed = true;
            const live = this.store.get(s.id)!;
            delete live.handoff; // the organiser may try again
            this.ctx.logger.warn('people.handoff_failed', { reason: r.reason });
          }
          break;
        }
        case 'capped':
          this.counters.capped++;
          this.ctx.logger.info('people.capped', { kind: e.kind });
          break;
        case 'send':
          await this.sendEffect(this.store.get(s.id) ?? s, e, replyTo, handoffFailed);
          break;
      }
    }
  }

  private async sendEffect(s: Session, e: Extract<Effect, { type: 'send' }>, replyTo: string | undefined, handoffFailed: boolean): Promise<void> {
    const p = s.participants[e.to];
    if (!p) return;
    const vars = handoffFailed && e.kind === 'handoff' ? { ...e.vars, failed: 1 } : e.vars;
    const view = { session: s, to: p, cfg: this.ctx.cfg as GatewayConfig, vars };
    const open = this.ctx.windows.isOpen(e.to, this.ctx.clock.now(), 'people');
    const essential = e.kind === 'its_on' || e.kind === 'reminder' || e.kind === 'decide' || e.kind === 'handoff' || e.kind === 'cancelled';
    const key = `pp:${s.id}:${e.to}:${e.sentIndex}`;
    let msg: OutboundMessage | undefined;
    if (open) msg = render(e.kind, view);
    else {
      const t = templateFor(e.kind, view);
      if (t) msg = { type: 'template', name: t.name, vars: t.vars, buttonPayloads: t.buttonPayloads };
    }
    if (!msg) {
      // The 24-hour window is closed and there is no template for this: it waits for the person to write. Counted, not sent.
      this.ctx.logger.info('people.no_window', { kind: e.kind });
      return;
    }
    const r: SendResult = await this.ctx.sender.send(e.to, msg, {
      purpose: `pp_${e.kind}`,
      planId: s.id,
      idempotencyKey: key,
      essential,
      ...(replyTo && open ? { replyTo } : {}),
    });
    if (!r.ok) this.ctx.logger.warn('people.send_failed', { kind: e.kind, reason: r.reason });
  }

  /** One short free-form message not tied to a plan (the monthly limit line). Keyed so a retry is not sent twice. */
  private async sendLoose(to: PhoneHash, msg: OutboundMessage, key: string, replyTo?: string): Promise<void> {
    await this.ctx.sender.send(to, msg, { purpose: 'pp_limit', idempotencyKey: `pp:${key}`, ...(replyTo ? { replyTo } : {}) });
  }

  // ---- For the API and the admin -------------------------------------------------------------------------

  /** A plan for the organiser's app or an operator: counts and names the organiser may see; no phone hashes. */
  summary(s: Session) {
    return summarySession(s);
  }
}


/** What an app may show of a plan: counts, the options and the winner. No phone hashes and no names of friends. */
export function summarySession(s: Session) {
  const ps = Object.values(s.participants);
  const counted = (p: (typeof ps)[number]) => p.consent === 'yes' && p.rsvp === 'in' && !p.stopped;
  return {
    id: s.id,
    code: s.code,
    status: s.status,
    occasion: s.occasion,
    startsAt: s.startsAt ?? null,
    cutoffAt: s.cutoffAt ?? null,
    lockAt: s.lockAt ?? null,
    takeSuggestions: s.takeSuggestions,
    options: s.options.map((o) => ({ id: o.id, name: o.name, picks: ps.filter((p) => p.vote === o.id && counted(p)).length })),
    winner: s.winnerId ? (s.options.find((o) => o.id === s.winnerId)?.name ?? null) : null,
    winnerReason: s.winnerReason ?? null,
    in: ps.filter(counted).length,
    out: ps.filter((p) => p.rsvp === 'out' && p.consent === 'yes' && !p.stopped).length,
    waiting: ps.filter((p) => p.consent === 'pending' && !p.stopped).length,
    handoff: s.handoff ? { kind: s.handoff.kind, placeName: s.handoff.placeName, partySize: s.handoff.partySize } : null,
  };
}
