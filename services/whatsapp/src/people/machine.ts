import type { PhoneHash } from '../privacy/hash.js';
import { canSend } from './budget.js';
import { deadlinesFor, lockTimeFor } from './deadlines.js';
import { countedParticipants, pickWinner } from './huddle.js';
import { normalise } from './time.js';
import type { Effect, Env, Input, MessageKind, OrganiserAction, Participant, PeopleConfig, PlanOption, Result, Session } from './types.js';

/**
 * The 1:1 plan as a state machine. `transition` is a pure function: the same session, input and clock
 * always give the same new session and the same list of effects (messages to send, consent to record,
 * a booking hand-off). It does no I/O, reads no clock of its own and sends nothing. The service
 * (service.ts) turns WhatsApp messages into inputs and carries the effects out.
 *
 * Rules held here, each with a test:
 * - A person gets nothing until they have written to us (JOIN, or the organiser's first message).
 * - Nobody is counted, asked to vote or sent anything but the consent question until they say yes to it.
 * - STOP (people/service.ts passes it in as `stop`) ends every message to that person at once.
 * - No friend gets more than the cap for one plan (budget.ts). Effects the cap refuses are `capped`.
 * - The cutoff picks by huddle.ts; "It's on" goes to everyone who is in, once.
 * - Book hands the plan over once (a `handoff` effect) and sends nothing to a venue from here.
 */

export type SuggestFn = (occasion: string, startsAt: Date) => PlanOption[];

export interface MachineEnv extends Env {
  /** Tilly's picks for a plan, by rules (people/suggest.ts). Called when ideas open. */
  suggest: SuggestFn;
}

function clone(s: Session): Session {
  return structuredClone(s);
}

const iso = (d: Date) => d.toISOString();

const slug = (name: string) => normalise(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

export function optionId(name: string, taken: Set<string>): string {
  const base = slug(name) || 'place';
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

export function inCount(s: Session): number {
  return countedParticipants(s.participants).length;
}

function newParticipant(hash: PhoneHash, role: Participant['role'], now: Date, name?: string): Participant {
  return { hash, role, ...(name ? { firstName: name } : {}), consent: 'pending', rsvp: 'in', ideas: 0, sent: 0, sentKinds: [], joinedAt: iso(now) };
}

class Out {
  readonly effects: Effect[] = [];
  constructor(
    private readonly s: Session,
    private readonly cfg: PeopleConfig,
  ) {}
  /** Sends one message if the budget allows. Returns whether it was queued. */
  send(to: PhoneHash, kind: MessageKind, vars?: Record<string, string | number>): boolean {
    const p = this.s.participants[to];
    if (!p || p.stopped) return false;
    if (!canSend(this.s, p, kind, this.cfg)) {
      this.effects.push({ type: 'capped', to, kind });
      return false;
    }
    p.sent += 1;
    p.sentKinds.push(kind);
    this.effects.push({ type: 'send', to, kind, sentIndex: p.sent, ...(vars ? { vars } : {}) });
    return true;
  }
  push(e: Effect): void {
    this.effects.push(e);
  }
}

function refuse(session: Session, reason: string, effects: Effect[] = []): Result {
  return { session, effects, refused: { reason } };
}

/** Everyone who is in and has said yes, as hashes. */
function audience(s: Session): PhoneHash[] {
  return countedParticipants(s.participants).map((p) => p.hash);
}

function setDeadlines(s: Session, env: MachineEnv, from: Date): void {
  const d = deadlinesFor(from, new Date(s.startsAt!), env.tz, env.cfg);
  s.ideasCloseAt = iso(d.ideasCloseAt);
  s.cutoffAt = iso(d.cutoffAt);
  s.lockAt = iso(d.lockAt);
  if (d.reminderAt) s.reminderAt = iso(d.reminderAt);
  else delete s.reminderAt;
}

export interface StartInput {
  id: string;
  code: string;
  organiser: PhoneHash;
  name?: string;
  occasion: string;
  startsAt?: string;
  dayHint?: string;
  takeSuggestions: boolean;
  letTillyPick: boolean;
  hasChatConsent: boolean;
}

/** The organiser's first message. Makes the session and the first reply. */
export function startSession(input: StartInput, env: MachineEnv): Result {
  const s: Session = {
    id: input.id,
    code: input.code,
    status: 'pending_consent',
    organiser: input.organiser,
    occasion: input.occasion,
    ...(input.dayHint ? { dayHint: input.dayHint } : {}),
    ...(input.startsAt ? { startsAt: input.startsAt } : {}),
    createdAt: iso(env.now),
    takeSuggestions: input.takeSuggestions,
    letTillyPick: input.letTillyPick,
    options: [],
    participants: {},
    refused: { ideas: 0, options: 0 },
  };
  s.participants[input.organiser] = newParticipant(input.organiser, 'organiser', env.now, input.name);
  const out = new Out(s, env.cfg);
  if (!input.hasChatConsent) {
    out.send(input.organiser, 'consent');
    return { session: s, effects: out.effects };
  }
  s.participants[input.organiser]!.consent = 'yes';
  out.push({ type: 'consent', who: input.organiser, answer: 'yes' });
  openPlan(s, env, out);
  return { session: s, effects: out.effects };
}

/** After the organiser's yes: ask for the time, or open ideas and votes and tell the organiser what to share. */
function openPlan(s: Session, env: MachineEnv, out: Out): void {
  if (!s.startsAt) {
    s.status = 'needs_time';
    out.send(s.organiser, 'need_time');
    return;
  }
  s.status = 'collecting';
  setDeadlines(s, env, env.now);
  if (!s.options.length) {
    const picks = s.letTillyPick ? env.suggest(s.occasion, new Date(s.startsAt)).slice(0, 1) : env.suggest(s.occasion, new Date(s.startsAt));
    s.options = picks.slice(0, env.cfg.maxOptions).map((o, i) => ({ ...o, order: i }));
  }
  out.send(s.organiser, 'started');
  out.send(s.organiser, 'share');
}

export function transition(session: Session, input: Input, env: MachineEnv): Result {
  const s = clone(session);
  const out = new Out(s, env.cfg);
  const done = (): Result => ({ session: s, effects: out.effects });
  const p = 'from' in input ? s.participants[input.from] : undefined;

  switch (input.type) {
    case 'join':
      return join(s, input, env, out);

    case 'consent': {
      if (!p || p.consent !== 'pending') return refuse(session, 'not_waiting_for_consent');
      if (input.answer === 'no') {
        p.consent = 'no';
        out.push({ type: 'consent', who: p.hash, answer: 'no' });
        out.send(p.hash, 'consent_no');
        if (p.role === 'organiser') {
          s.status = 'cancelled';
          s.cancelledAt = iso(env.now);
          s.options = [];
        }
        return done();
      }
      p.consent = 'yes';
      out.push({ type: 'consent', who: p.hash, answer: 'yes' });
      if (p.role === 'organiser') {
        if (s.status === 'pending_consent') openPlan(s, env, out);
        return done();
      }
      out.push({ type: 'member_event', event: 'joined', who: p.hash });
      welcomeTo(s, p, env, out);
      return done();
    }

    case 'time': {
      if (!p || p.role !== 'organiser' || p.consent !== 'yes') return refuse(session, 'not_organiser');
      if (s.status !== 'needs_time') return refuse(session, 'not_waiting_for_time');
      if (!input.startsAt) {
        if (input.dayHint) s.dayHint = input.dayHint;
        out.send(p.hash, 'need_time', { problem: input.problem ?? 'unreadable' });
        return done();
      }
      s.startsAt = input.startsAt;
      delete s.dayHint;
      openPlan(s, env, out);
      return done();
    }

    case 'rsvp': {
      if (!p || p.consent !== 'yes') return refuse(session, 'not_in_plan');
      if (s.status === 'cancelled' || s.status === 'closed') return refuse(session, 'plan_over');
      if (p.role === 'organiser' && input.answer === 'out') return refuse(session, 'organiser_cannot_leave');
      if (input.answer === 'out') {
        if (p.rsvp === 'out') return refuse(session, 'already_out');
        p.rsvp = 'out';
        delete p.vote;
        out.push({ type: 'member_event', event: 'cant_make_it', who: p.hash });
        out.send(p.hash, 'ack', { what: 'out' });
        return done();
      }
      if (p.rsvp === 'in') return refuse(session, 'already_in');
      p.rsvp = 'in';
      out.push({ type: 'member_event', event: 'back_in', who: p.hash });
      out.send(p.hash, 'ack', { what: 'back' });
      return done();
    }

    case 'vote': {
      if (!p || p.consent !== 'yes') return refuse(session, 'not_in_plan');
      if (s.status !== 'collecting') {
        out.send(p.hash, 'ack', { what: 'closed' });
        return { ...done(), refused: { reason: 'voting_closed' } };
      }
      const opt = s.options.find((o) => o.id === input.optionId);
      if (!opt) return refuse(session, 'unknown_option');
      // Picking a place is also saying "I'm in" (Simple mode).
      if (p.rsvp === 'out') {
        p.rsvp = 'in';
        out.push({ type: 'member_event', event: 'back_in', who: p.hash });
      }
      p.vote = opt.id;
      out.send(p.hash, 'ack', { what: 'vote', place: opt.name });
      return done();
    }

    case 'idea': {
      if (!p || p.consent !== 'yes') return refuse(session, 'not_in_plan');
      const organiser = p.role === 'organiser';
      const open = s.status === 'collecting' && (organiser || (s.takeSuggestions && !passed(env.now, s.ideasCloseAt)));
      const organiserLate = organiser && s.status === 'deciding' && !s.handoff;
      if (!open && !organiserLate) {
        s.refused.ideas++;
        const off = !s.takeSuggestions && !organiser;
        out.send(p.hash, 'ack', { what: off ? 'ideas_off' : 'ideas_closed' });
        return { ...done(), refused: { reason: off ? 'ideas_off' : 'ideas_closed' } };
      }
      if (!organiser && p.ideas >= env.cfg.ideasPerFriend) {
        s.refused.ideas++;
        out.send(p.hash, 'ack', { what: 'too_many_ideas' });
        return { ...done(), refused: { reason: 'too_many_ideas' } };
      }
      const key = slug(input.name);
      let opt = s.options.find((o) => slug(o.name) === key);
      if (!opt) {
        if (s.options.length >= env.cfg.maxOptions) {
          s.refused.options++;
          out.send(p.hash, 'ack', { what: 'too_many_options' });
          return { ...done(), refused: { reason: 'too_many_options' } };
        }
        opt = { id: optionId(input.name, new Set(s.options.map((o) => o.id))), name: input.name, source: organiser ? 'organiser' : 'friend', fit: organiser ? 60 : 40, order: s.options.length };
        s.options.push(opt);
      }
      p.ideas++;
      if (organiserLate) {
        s.winnerId = opt.id;
        s.winnerReason = 'organiser_chose';
        s.pickingAnother = false;
        if (nearStart(s, env)) {
          lock(s, env, out, 'organiser', { soon: true });
          return done();
        }
        extendLock(s, env);
        out.send(s.organiser, 'decide');
        return done();
      }
      if (!s.letTillyPick && s.status === 'collecting') p.vote = opt.id;
      out.send(p.hash, 'ack', { what: 'idea', place: opt.name });
      return done();
    }

    case 'ask_status': {
      if (!p || p.consent !== 'yes') return refuse(session, 'not_in_plan');
      out.send(p.hash, 'status');
      return done();
    }

    case 'late': {
      if (!p || p.consent !== 'yes' || p.rsvp !== 'in') return refuse(session, 'not_in_plan');
      p.late = true;
      out.push({ type: 'member_event', event: 'running_late', who: p.hash });
      return done();
    }

    case 'stop': {
      if (!p) return refuse(session, 'not_in_plan');
      return stop(s, p, env, out);
    }

    case 'organiser': {
      if (!p || p.role !== 'organiser') return refuse(session, 'not_organiser');
      if (p.consent !== 'yes') return refuse(session, 'organiser_has_not_agreed');
      return organiserAction(s, p, input.action, env, out);
    }

    case 'tick':
      return tick(s, env, out);
  }
}

function passed(now: Date, v: string | undefined): boolean {
  return v !== undefined && now.getTime() >= new Date(v).getTime();
}

/** The start is ahead, but too near for the organiser's 15 minutes to confirm (plan/12 K2): decide straight away. */
function nearStart(s: Session, env: MachineEnv): boolean {
  const now = env.now.getTime();
  const start = s.startsAt ? new Date(s.startsAt).getTime() : NaN;
  return now < start && lockTimeFor(now, start, env.cfg) === now;
}

function extendLock(s: Session, env: MachineEnv): void {
  const later = env.now.getTime() + env.cfg.lockGraceMin * 60_000;
  if (!s.lockAt || new Date(s.lockAt).getTime() < later) s.lockAt = iso(new Date(later));
}

function join(s: Session, input: Extract<Input, { type: 'join' }>, env: MachineEnv, out: Out): Result {
  const existing = s.participants[input.from];
  if (existing) {
    const over = s.status === 'cancelled' || s.status === 'closed';
    if (over) {
      // One line that the plan has ended, once; more JOINs get nothing.
      if (existing.sentKinds.includes('ended') || existing.stopped) return refuse(s, 'already_told');
      out.send(input.from, 'ended');
      return { session: s, effects: out.effects };
    }
    if (existing.stopped) {
      // They sent STOP and then START and wrote JOIN again: they are asking to be in. The notice is asked again.
      existing.stopped = false;
      existing.consent = 'pending';
      existing.rsvp = 'in';
      delete existing.vote;
      out.send(existing.hash, 'consent');
      return { session: s, effects: out.effects };
    }
    // A second JOIN changes nothing and costs nothing: no reply (the budget would not survive a person typing JOIN ten times).
    if (existing.consent === 'yes' && existing.rsvp === 'out') {
      existing.rsvp = 'in';
      out.push({ type: 'member_event', event: 'back_in', who: existing.hash });
      return { session: s, effects: out.effects };
    }
    return refuse(s, 'already_joined');
  }
  if (s.status === 'cancelled' || s.status === 'closed') {
    s.participants[input.from] = newParticipant(input.from, 'friend', env.now);
    // The consent question is not asked for a plan that is over; one line says so.
    out.send(input.from, 'ended');
    return { session: s, effects: out.effects };
  }
  if (s.status === 'pending_consent' || s.status === 'needs_time') return refuse(s, 'plan_not_open');
  const friends = Object.values(s.participants).filter((x) => x.role === 'friend').length;
  if (friends >= env.cfg.maxFriends) {
    s.participants[input.from] = newParticipant(input.from, 'friend', env.now);
    out.send(input.from, 'ended', { reason: 'full' });
    return { session: s, effects: out.effects };
  }
  const p = newParticipant(input.from, 'friend', env.now);
  s.participants[input.from] = p;
  if (input.hasChatConsent) {
    // Said yes to Plansy's notice for an earlier plan: not asked again for the same words (docs/legal/07, C-WAC).
    p.consent = 'yes';
    out.push({ type: 'consent', who: p.hash, answer: 'yes' });
    out.push({ type: 'member_event', event: 'joined', who: p.hash });
    welcomeTo(s, p, env, out);
  } else {
    out.send(p.hash, 'consent');
  }
  return { session: s, effects: out.effects };
}

/** What a friend who has said yes sees first, by where the plan is. */
function welcomeTo(s: Session, p: Participant, _env: MachineEnv, out: Out): void {
  if (s.status === 'on') out.send(p.hash, 'its_on', { late: 1 });
  else if (s.status === 'collecting' || s.status === 'deciding') out.send(p.hash, 'welcome');
  else out.send(p.hash, 'ended');
}

function stop(s: Session, p: Participant, env: MachineEnv, out: Out): Result {
  p.stopped = true;
  p.rsvp = 'out';
  delete p.vote;
  if (p.role === 'organiser' && s.status !== 'cancelled' && s.status !== 'closed') {
    // The organiser withdrew: the plan cannot go on without them. Friends who are in are told once.
    cancelPlan(s, env, out, p.hash);
  }
  return { session: s, effects: out.effects };
}

function cancelPlan(s: Session, env: MachineEnv, out: Out, except?: PhoneHash): void {
  const wasOpen = s.status !== 'cancelled' && s.status !== 'closed' && s.status !== 'pending_consent' && s.status !== 'needs_time';
  s.status = 'cancelled';
  s.cancelledAt = iso(env.now);
  if (!wasOpen) return;
  for (const h of audience(s)) {
    if (h === except) continue;
    out.send(h, 'cancelled');
  }
}

function decide(s: Session, env: MachineEnv, out: Out, by: 'organiser' | 'time'): void {
  const pick = pickWinner(s.options, s.participants, s.organiser, s.letTillyPick);
  s.status = 'deciding';
  s.lockAt = iso(new Date(env.now.getTime() + env.cfg.lockGraceMin * 60_000));
  if (pick) {
    s.winnerId = pick.winner.id;
    s.winnerReason = pick.reason;
    if (nearStart(s, env)) {
      s.lockAt = iso(env.now);
      lock(s, env, out, by, { soon: true });
      return;
    }
    out.send(s.organiser, 'decide', { runnersUp: pick.runnersUp.length });
  } else {
    delete s.winnerId;
    out.send(s.organiser, 'decide', { none: 1 });
  }
}

function lock(s: Session, env: MachineEnv, out: Out, by: 'organiser' | 'time', opts: { skipOrganiserCopy?: boolean; soon?: boolean } = {}): void {
  s.status = 'on';
  s.lockedAt = iso(env.now);
  s.lockedBy = by;
  s.pickingAnother = false;
  s.itsOnSent = true;
  // Decided straight away because the start is near: no room for a reminder, "It's on" is the reminder.
  if (opts.soon) delete s.reminderAt;
  for (const h of audience(s)) {
    if (opts.skipOrganiserCopy && h === s.organiser) continue;
    if (opts.soon && h === s.organiser) out.send(h, 'its_on', { soon: 1 });
    else out.send(h, 'its_on');
  }
}

function organiserAction(s: Session, p: Participant, a: OrganiserAction, env: MachineEnv, out: Out): Result {
  const over = s.status === 'cancelled' || s.status === 'closed';
  if (over) {
    out.send(p.hash, 'ended');
    return { session: s, effects: out.effects, refused: { reason: 'plan_over' } };
  }
  switch (a.kind) {
    case 'cancel': {
      cancelPlan(s, env, out, p.hash);
      out.send(p.hash, 'ack', { what: 'cancelled' });
      return { session: s, effects: out.effects };
    }
    case 'lock_now': {
      if (s.status === 'collecting') {
        decide(s, env, out, 'organiser');
        return { session: s, effects: out.effects };
      }
      if (s.status === 'deciding' && s.winnerId) {
        lock(s, env, out, 'organiser');
        return { session: s, effects: out.effects };
      }
      return refuse(s, 'nothing_to_lock');
    }
    case 'tilly_pick': {
      if (s.status !== 'collecting') return refuse(s, 'too_late');
      s.letTillyPick = true;
      out.send(p.hash, 'ack', { what: 'tilly_pick' });
      return { session: s, effects: out.effects };
    }
    case 'pick_another': {
      if (s.status !== 'deciding') {
        out.send(p.hash, 'ack', { what: 'not_ready' });
        return { session: s, effects: out.effects, refused: { reason: 'nothing_to_change' } };
      }
      s.pickingAnother = true;
      out.send(p.hash, 'pick_another');
      return { session: s, effects: out.effects };
    }
    case 'choose': {
      if (s.status !== 'deciding') return refuse(s, 'nothing_to_change');
      const opt = s.options.find((o) => o.id === a.optionId);
      if (!opt) return refuse(s, 'unknown_option');
      s.winnerId = opt.id;
      s.winnerReason = 'organiser_chose';
      s.pickingAnother = false;
      if (nearStart(s, env)) {
        lock(s, env, out, 'organiser', { soon: true });
        return { session: s, effects: out.effects };
      }
      extendLock(s, env);
      out.send(p.hash, 'decide', { changed: 1 });
      return { session: s, effects: out.effects };
    }
    case 'book':
    case 'walk_in': {
      if (s.status !== 'deciding' && s.status !== 'on') {
        out.send(p.hash, 'ack', { what: 'not_ready' });
        return { session: s, effects: out.effects, refused: { reason: 'not_ready' } };
      }
      if (!s.winnerId) return refuse(s, 'no_winner');
      if (s.handoff) return refuse(s, 'already_handed_off');
      const opt = s.options.find((o) => o.id === s.winnerId)!;
      const n = inCount(s);
      const record = { kind: a.kind === 'book' ? ('book' as const) : ('walk_in' as const), at: iso(env.now), placeName: opt.name, partySize: n };
      if (s.status === 'deciding') lock(s, env, out, 'organiser', { skipOrganiserCopy: true });
      s.handoff = record;
      if (a.kind === 'book') {
        out.push({ type: 'handoff', handoff: record, organiser: s.organiser, sessionId: s.id, slot: s.startsAt!, optionName: opt.name });
        out.send(p.hash, 'handoff');
      } else out.send(p.hash, 'walk_in');
      return { session: s, effects: out.effects };
    }
    case 'change_time': {
      if (!a.startsAt) {
        out.send(p.hash, 'need_time', { problem: a.problem ?? 'unreadable' });
        return { session: s, effects: out.effects, refused: { reason: 'time_unreadable' } };
      }
      s.startsAt = a.startsAt;
      if (s.status === 'collecting') {
        s.ideasClosed = false;
        setDeadlines(s, env, env.now);
        out.send(p.hash, 'ack', { what: 'time_changed' });
      } else if (s.status === 'deciding') {
        const d = deadlinesFor(env.now, new Date(a.startsAt), env.tz, env.cfg);
        if (d.reminderAt) s.reminderAt = iso(d.reminderAt);
        else delete s.reminderAt;
        out.send(p.hash, 'ack', { what: 'time_changed' });
      } else {
        // Already "on": friends are told again with the new time (a second "It's on", if their budget allows).
        const d = deadlinesFor(env.now, new Date(a.startsAt), env.tz, env.cfg);
        if (d.reminderAt) s.reminderAt = iso(d.reminderAt);
        else delete s.reminderAt;
        s.reminderSent = false;
        for (const h of audience(s)) out.send(h, 'its_on', { changed: 1 });
      }
      return { session: s, effects: out.effects };
    }
  }
}

function tick(s: Session, env: MachineEnv, out: Out): Result {
  const now = env.now;
  const result = () => ({ session: s, effects: out.effects });
  if (s.status === 'pending_consent' && now.getTime() - new Date(s.createdAt).getTime() > 24 * 3_600_000) {
    s.status = 'closed';
    return result();
  }
  if (s.status === 'collecting') {
    if (passed(now, s.cutoffAt)) decide(s, env, out, 'time');
    else if (!s.ideasClosed && s.takeSuggestions && !s.letTillyPick && passed(now, s.ideasCloseAt)) {
      s.ideasClosed = true;
      // "Ideas are in": the list goes to friends who have not picked yet (those who did need nothing more).
      for (const p of countedParticipants(s.participants)) if (!p.vote && p.role === 'friend') out.send(p.hash, 'vote');
    }
  } else if (s.status === 'deciding' && passed(now, s.lockAt)) {
    if (s.winnerId) lock(s, env, out, 'time');
    else cancelPlan(s, env, out);
  } else if (s.status === 'on') {
    if (!s.reminderSent && s.reminderAt && passed(now, s.reminderAt) && now.getTime() < new Date(s.startsAt!).getTime()) {
      s.reminderSent = true;
      for (const h of audience(s)) out.send(h, 'reminder');
    }
    if (s.startsAt && now.getTime() > new Date(s.startsAt).getTime() + 6 * 3_600_000) s.status = 'closed';
  }
  return result();
}
