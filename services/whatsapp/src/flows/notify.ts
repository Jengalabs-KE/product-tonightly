import type { PhoneHash } from '../privacy/hash.js';
import type { PlanSummary } from '../clients/huddle.js';
import type { SendResult } from '../send/sender.js';
import { formatDay, formatTime, localDay, localParts } from '../util/clock.js';
import type { FlowContext } from './context.js';
import { occasionLabel, planLink, planWhen } from './format.js';
import { encodePayload } from './payloads.js';

/**
 * Business-initiated plan messages. All use approved utility templates (or marketing for the
 * Take prompt), go only to people with the right consent, and skip anyone who sent STOP.
 * Each returns one result per recipient so the caller (agents service, Huddle engine) can
 * fall back to app push for anyone the message did not reach.
 */
export interface NotifyResult {
  memberRef: string;
  result: SendResult | { ok: false; reason: 'not_on_whatsapp' | 'not_in_plan' | 'plan_closed' };
}

async function toRef(ctx: FlowContext, memberRef: string, fn: (h: PhoneHash) => Promise<SendResult>): Promise<NotifyResult> {
  const h = ctx.contacts.resolve(memberRef);
  if (!h) return { memberRef, result: { ok: false, reason: 'not_on_whatsapp' } };
  return { memberRef, result: await fn(h) };
}

/** Members of the plan reachable on WhatsApp who have not said "can't make it". */
async function activeRefs(ctx: FlowContext, planId: string): Promise<string[]> {
  const refs: string[] = [];
  for (const h of ctx.threads.members(planId)) {
    if (ctx.threads.isOut(planId, h)) continue;
    refs.push(ctx.contacts.refsFor(h)[0]!);
  }
  return refs;
}

export async function sendPlanInvite(ctx: FlowContext, planId: string, memberRef: string): Promise<NotifyResult> {
  const plan = await ctx.huddle.getPlan(planId);
  if (!plan) throw new Error(`unknown plan ${planId}`);
  return toRef(ctx, memberRef, (h) =>
    ctx.sender.send(
      h,
      {
        type: 'template',
        name: 'plan_invite',
        vars: [plan.organiserFirstName, occasionLabel(plan.occasion), planWhen(plan, ctx.cfg.timeZone), planLink(ctx.cfg.planLinkBase, plan.code)],
        buttonPayloads: [encodePayload({ action: 'join', planId }), encodePayload({ action: 'out', planId })],
      },
      { purpose: 'plan_invite', planId, idempotencyKey: `plan_invite:${planId}:${h}` },
    ),
  );
}

export async function sendVoteReminders(ctx: FlowContext, planId: string, requestId?: string): Promise<NotifyResult[]> {
  const plan = await ctx.huddle.getPlan(planId);
  if (!plan || plan.status !== 'open') return [];
  const pending = new Set(await ctx.huddle.pendingVoters(planId));
  const voted = await ctx.huddle.votedCount(planId);
  // One reminder round per caller request; without a request id, at most one per plan per hour.
  const now = ctx.clock.now();
  const round = requestId ?? `${localDay(now, ctx.cfg.timeZone)}T${localParts(now, ctx.cfg.timeZone).hour}`;
  const out: NotifyResult[] = [];
  for (const ref of await activeRefs(ctx, planId)) {
    const h = ctx.contacts.resolve(ref)!;
    if (!ctx.contacts.refsFor(h).some((r) => pending.has(r))) continue;
    out.push(await toRef(ctx, ref, (hh) => voteReminderTo(ctx, plan, voted, hh, round)));
  }
  return out;
}

function voteReminderTo(ctx: FlowContext, plan: PlanSummary, voted: number, h: PhoneHash, round: string): Promise<SendResult> {
  const planId = plan.planId;
  return ctx.sender.send(
    h,
    {
      type: 'template',
      name: 'vote_reminder',
      vars: [String(voted), String(plan.inCount), occasionLabel(plan.occasion), formatTime(plan.deadline, ctx.cfg.timeZone)],
      buttonPayloads: [encodePayload({ action: 'votemenu', planId }), encodePayload({ action: 'out', planId })],
    },
    { purpose: 'vote_reminder', planId, idempotencyKey: sendKey({ kind: 'vote_reminder', planId, round }, h) },
  );
}

export async function notifyItsOn(ctx: FlowContext, planId: string, slot: Date): Promise<NotifyResult[]> {
  const plan = await ctx.huddle.getPlan(planId);
  if (!plan?.winner) throw new Error(`plan ${planId} has no winner yet`);
  const out: NotifyResult[] = [];
  for (const ref of await activeRefs(ctx, planId)) {
    out.push(await toRef(ctx, ref, (h) => itsOnTo(ctx, planId, plan.winner!.placeName, slot, h)));
  }
  return out;
}

/** One person's "It's on". The key is the same for the Plan-wide send and a per-person one, so the two never both go out. */
function itsOnTo(ctx: FlowContext, planId: string, placeName: string, slot: Date, h: PhoneHash): Promise<SendResult> {
  return ctx.sender.send(
    h,
    {
      type: 'template',
      name: 'its_on',
      vars: [placeName, formatDay(slot, ctx.cfg.timeZone), formatTime(slot, ctx.cfg.timeZone)],
      buttonPayloads: [encodePayload({ action: 'out', planId })],
    },
    { purpose: 'its_on', planId, idempotencyKey: sendKey({ kind: 'its_on', planId, slot }, h) },
  );
}

export async function sendPlanReminder(ctx: FlowContext, planId: string, placeName: string, slot: Date, directionsLink: string): Promise<NotifyResult[]> {
  const out: NotifyResult[] = [];
  for (const ref of await activeRefs(ctx, planId)) {
    out.push(await toRef(ctx, ref, (h) => planReminderTo(ctx, planId, placeName, slot, directionsLink, h, 'soon')));
  }
  return out;
}

/**
 * One person's reminder. services/notify sends up to three per Plan (`day_before`, `soon`,
 * `leave_now`), each with a key of its own; the Plan-wide reminder is the `soon` one, so the two
 * never both go out.
 */
function planReminderTo(ctx: FlowContext, planId: string, placeName: string, slot: Date, directionsLink: string, h: PhoneHash, when: string): Promise<SendResult> {
  return ctx.sender.send(
    h,
    {
      type: 'template',
      name: 'plan_reminder',
      vars: [placeName, formatTime(slot, ctx.cfg.timeZone), formatDay(slot, ctx.cfg.timeZone), directionsLink],
      buttonPayloads: [encodePayload({ action: 'late', planId }), encodePayload({ action: 'out', planId })],
    },
    { purpose: 'plan_reminder', planId, idempotencyKey: sendKey({ kind: 'plan_reminder', planId, slot, when }, h) },
  );
}

/** A message services/notify asks for, for one person (the WhatsApp worker's `notify` command). */
export type MemberNotice =
  | { kind: 'its_on'; planId: string; slot: Date }
  /** `when`: services/notify's reminder (day_before, soon, leave_now); each is sent at most once. */
  | { kind: 'plan_reminder'; planId: string; slot: Date; placeName: string; directionsLink: string; when: string }
  /** `round` makes the key: one reminder per round (services/notify passes its notification ID). */
  | { kind: 'vote_reminder'; planId: string; round: string }
  /**
   * Thursday weekend ideas (marketing template, founder decision #14). Not about a Plan. `round` makes
   * the key (services/notify passes its notification ID; it queues at most one a week per person).
   */
  | { kind: 'weekend_ideas'; crewId: string; crewName: string; ideas: string[]; round: string };

type KeyParts =
  | Pick<Extract<MemberNotice, { kind: 'its_on' }>, 'kind' | 'planId' | 'slot'>
  | Pick<Extract<MemberNotice, { kind: 'plan_reminder' }>, 'kind' | 'planId' | 'slot' | 'when'>
  | Extract<MemberNotice, { kind: 'vote_reminder' }>
  | Pick<Extract<MemberNotice, { kind: 'weekend_ideas' }>, 'kind' | 'round'>;

/** The send key of one person's message: the Plan-wide sends and the per-person ones share it. */
function sendKey(n: KeyParts, h: PhoneHash): string {
  switch (n.kind) {
    case 'its_on':
      return `its_on:${n.planId}:${n.slot.toISOString()}:${h}`;
    case 'plan_reminder':
      return `plan_reminder:${n.planId}:${n.slot.toISOString()}:${h}${n.when === 'soon' ? '' : `:${n.when}`}`;
    case 'vote_reminder':
      return `vote_reminder:${n.planId}:${h}:${n.round}`;
    case 'weekend_ideas':
      return `weekend_ideas:${n.round}:${h}`;
  }
}

/** The key `notifyMember` would send this under, for a host that asks whether it already went out. Null: not on WhatsApp. */
export function noticeKey(ctx: FlowContext, memberRef: string, n: MemberNotice): string | null {
  const h = ctx.contacts.resolve(memberRef);
  return h ? sendKey(n, h) : null;
}

/** Text for a `label` variable: letters, numbers and simple marks only, no links or long numbers. */
function asLabel(v: string, max: number): string {
  const t = v.replace(/[^\p{L}\p{N} '&.()-]/gu, ' ').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+/u, '').trim();
  if (/\d(?:[\s.\-()]*\d){6,}/.test(t) || /www\.|\b[a-z0-9-]+\.(com|net|org|ke|io|co|me|app|ly|link|example)\b/i.test(t)) return '';
  return [...t].slice(0, max).join('').trim();
}

/** "A, B, C": up to three ideas, cut whole ideas until it fits the template's 60-character label. */
export function ideaNames(ideas: readonly string[]): string {
  const clean = ideas.map((i) => asLabel(i, 60)).filter(Boolean).slice(0, 3);
  while (clean.length > 1 && clean.join(', ').length > 60) clean.pop();
  return clean.join(', ') || 'a few places';
}

/** The Crew's name for the template, or "your crew". */
export function crewLabel(name: string): string {
  return asLabel(name, 40) || 'your crew';
}

/**
 * One person's Plan message, with the same template, consent, STOP, window, budget and send key
 * as the Plan-wide flows above. A person who said "can't make it" gets nothing.
 */
export async function notifyMember(ctx: FlowContext, memberRef: string, n: MemberNotice): Promise<NotifyResult> {
  const h = ctx.contacts.resolve(memberRef);
  if (!h) return { memberRef, result: { ok: false, reason: 'not_on_whatsapp' } };
  if (n.kind === 'weekend_ideas') {
    // Marketing: the sender refuses it without the wa_marketing consent (the template's `needs`).
    const link = `${ctx.cfg.appLinkBase}/crew/${encodeURIComponent(n.crewId)}/new-plan`;
    return {
      memberRef,
      result: await ctx.sender.send(
        h,
        { type: 'template', name: 'weekend_ideas', vars: [crewLabel(n.crewName), ideaNames(n.ideas), link] },
        { purpose: 'weekend_ideas', idempotencyKey: sendKey(n, h) },
      ),
    };
  }
  if (ctx.threads.isOut(n.planId, h)) return { memberRef, result: { ok: false, reason: 'not_in_plan' } };
  if (n.kind === 'plan_reminder') return { memberRef, result: await planReminderTo(ctx, n.planId, n.placeName, n.slot, n.directionsLink, h, n.when) };
  const plan = await ctx.huddle.getPlan(n.planId);
  if (n.kind === 'its_on') {
    if (!plan?.winner) return { memberRef, result: { ok: false, reason: 'plan_closed' } };
    return { memberRef, result: await itsOnTo(ctx, n.planId, plan.winner.placeName, n.slot, h) };
  }
  if (!plan || plan.status !== 'open') return { memberRef, result: { ok: false, reason: 'plan_closed' } };
  return { memberRef, result: await voteReminderTo(ctx, plan, await ctx.huddle.votedCount(n.planId), h, n.round) };
}

export async function notifyBookingConfirmed(ctx: FlowContext, planId: string, placeName: string, slot: Date, partySize: number, code: string, bookingId: string): Promise<NotifyResult[]> {
  const out: NotifyResult[] = [];
  for (const ref of await activeRefs(ctx, planId)) {
    out.push(
      await toRef(ctx, ref, (h) =>
        ctx.sender.send(
          h,
          {
            type: 'template',
            name: 'booking_confirmed',
            vars: [placeName, formatDay(slot, ctx.cfg.timeZone), formatTime(slot, ctx.cfg.timeZone), String(partySize), code],
            buttonPayloads: [encodePayload({ action: 'out', planId })],
          },
          { purpose: 'booking_confirmed', planId, bookingId, idempotencyKey: `booking_confirmed:${bookingId}:${h}` },
        ),
      ),
    );
  }
  return out;
}

export async function notifyBookingDeclined(ctx: FlowContext, planId: string, placeName: string, slot: Date, bookingId: string): Promise<NotifyResult[]> {
  const plan = await ctx.huddle.getPlan(planId);
  const link = planLink(ctx.cfg.planLinkBase, plan?.code ?? planId);
  const out: NotifyResult[] = [];
  for (const ref of await activeRefs(ctx, planId)) {
    out.push(
      await toRef(ctx, ref, (h) =>
        ctx.sender.send(
          h,
          { type: 'template', name: 'booking_declined', vars: [placeName, formatDay(slot, ctx.cfg.timeZone), link] },
          { purpose: 'booking_declined', planId, bookingId, idempotencyKey: `booking_declined:${bookingId}:${h}` },
        ),
      ),
    );
  }
  return out;
}

/** Only the organiser can accept another time (docs/product/07 autonomy table). */
export async function notifyCounterOffer(ctx: FlowContext, organiserRef: string, placeName: string, requested: Date, offered: Date, bookingId: string, planId: string): Promise<NotifyResult> {
  const tz = ctx.cfg.timeZone;
  return toRef(ctx, organiserRef, (h) =>
    ctx.sender.send(
      h,
      {
        type: 'template',
        name: 'booking_counter_offer',
        vars: [placeName, formatTime(requested, tz), formatTime(offered, tz), formatDay(offered, tz)],
        buttonPayloads: [encodePayload({ action: 'ctr', bookingId, answer: 'accept' }), encodePayload({ action: 'ctr', bookingId, answer: 'decline' })],
      },
      { purpose: 'booking_counter_offer', planId, bookingId, idempotencyKey: `counter_offer:${bookingId}:${offered.toISOString()}` },
    ),
  );
}

export async function sendSquareUp(ctx: FlowContext, memberRef: string, planName: string, amount: string, payeeFirstName: string, splitLink: string, planId: string): Promise<NotifyResult> {
  return toRef(ctx, memberRef, (h) =>
    ctx.sender.send(h, { type: 'template', name: 'square_up_request', vars: [planName, amount, payeeFirstName, splitLink] }, { purpose: 'square_up', planId, idempotencyKey: `square_up:${planId}:${h}:${amount}:${payeeFirstName}` }),
  );
}

/** Marketing category: needs separate marketing consent (given in app settings). */
export async function sendTakePrompt(ctx: FlowContext, memberRef: string, placeName: string, takeLink: string): Promise<NotifyResult> {
  return toRef(ctx, memberRef, (h) => ctx.sender.send(h, { type: 'template', name: 'take_prompt', vars: [placeName, takeLink] }, { purpose: 'take_prompt', idempotencyKey: `take_prompt:${h}:${takeLink}` }));
}
