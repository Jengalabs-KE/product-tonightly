import type { PhoneHash } from '../privacy/hash.js';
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
  result: SendResult | { ok: false; reason: 'not_on_whatsapp' };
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
    out.push(
      await toRef(ctx, ref, (hh) =>
        ctx.sender.send(
          hh,
          {
            type: 'template',
            name: 'vote_reminder',
            vars: [String(voted), String(plan.inCount), occasionLabel(plan.occasion), formatTime(plan.deadline, ctx.cfg.timeZone)],
            buttonPayloads: [encodePayload({ action: 'votemenu', planId }), encodePayload({ action: 'out', planId })],
          },
          { purpose: 'vote_reminder', planId, idempotencyKey: `vote_reminder:${planId}:${hh}:${round}` },
        ),
      ),
    );
  }
  return out;
}

export async function notifyItsOn(ctx: FlowContext, planId: string, slot: Date): Promise<NotifyResult[]> {
  const plan = await ctx.huddle.getPlan(planId);
  if (!plan?.winner) throw new Error(`plan ${planId} has no winner yet`);
  const out: NotifyResult[] = [];
  for (const ref of await activeRefs(ctx, planId)) {
    out.push(
      await toRef(ctx, ref, (h) =>
        ctx.sender.send(
          h,
          {
            type: 'template',
            name: 'its_on',
            vars: [plan.winner!.placeName, formatDay(slot, ctx.cfg.timeZone), formatTime(slot, ctx.cfg.timeZone)],
            buttonPayloads: [encodePayload({ action: 'out', planId })],
          },
          { purpose: 'its_on', planId, idempotencyKey: `its_on:${planId}:${slot.toISOString()}:${h}` },
        ),
      ),
    );
  }
  return out;
}

export async function sendPlanReminder(ctx: FlowContext, planId: string, placeName: string, slot: Date, directionsLink: string): Promise<NotifyResult[]> {
  const out: NotifyResult[] = [];
  for (const ref of await activeRefs(ctx, planId)) {
    out.push(
      await toRef(ctx, ref, (h) =>
        ctx.sender.send(
          h,
          {
            type: 'template',
            name: 'plan_reminder',
            vars: [placeName, formatTime(slot, ctx.cfg.timeZone), formatDay(slot, ctx.cfg.timeZone), directionsLink],
            buttonPayloads: [encodePayload({ action: 'late', planId }), encodePayload({ action: 'out', planId })],
          },
          { purpose: 'plan_reminder', planId, idempotencyKey: `plan_reminder:${planId}:${slot.toISOString()}:${h}` },
        ),
      ),
    );
  }
  return out;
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
