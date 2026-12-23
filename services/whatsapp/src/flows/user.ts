import type { PlanSummary } from '../clients/huddle.js';
import { memberRefFor, type PhoneHash } from '../privacy/hash.js';
import type { OutboundMessage } from '../send/messages.js';
import { fit } from '../send/messages.js';
import { copy, NOTICE_VERSIONS } from '../templates/copy.js';
import type { InboundEvent } from '../webhook/parse.js';
import type { FlowContext } from './context.js';
import { occasionLabel, planWhen } from './format.js';
import { encodePayload, type Payload, type Vote } from './payloads.js';
import { handlePoster, handlePosterAnswer } from './poster.js';
import { classify } from './scope-guard.js';
import { handleCounterDecision } from './venue.js';

type MessageEvent = Extract<InboundEvent, { kind: 'message' }>;

/**
 * Everything a person (not a venue) can do on the number: join a plan, say they are 18 or older, vote, say "can't make
 * it", running late, forward a poster, answer a counter-offer (organiser), STOP and START.
 * Anything else gets a short pointer to the app.
 */
export async function handleUserMessage(ctx: FlowContext, ev: MessageEvent, who: PhoneHash): Promise<void> {
  const intent = classify(ev.content);
  const say = (m: OutboundMessage | string, purpose: string, extra: { allowOptedOut?: boolean } = {}) =>
    ctx.sender.send(who, typeof m === 'string' ? { type: 'text', body: m } : m, { purpose, replyTo: ev.messageId, idempotencyKey: `reply:${ev.messageId}:${purpose}`, ...extra });

  if (intent.kind === 'stop') return stop(ctx, who, ev.at, say);
  if (intent.kind === 'start') return start(ctx, who, ev.at, say);
  if (ctx.optOut.has(who)) return; // after STOP we reply only to START

  switch (intent.kind) {
    case 'help':
      await say(copy.help(ctx.cfg.appLinkBase), 'help');
      return;
    case 'find':
      await say(copy.findInApp(`${ctx.cfg.appLinkBase}/ask`), 'find_redirect');
      return;
    case 'off_topic':
      ctx.logger.info('scope.off_topic', {}); // the text itself is not logged
      await say(copy.offTopic(ctx.cfg.appLinkBase), 'off_topic');
      return;
    case 'unsupported':
    case 'stale_tap':
      await say(copy.unsupported, 'unsupported');
      return;
    case 'not_a_photo':
      await say(copy.posterWrongType, 'poster_reply');
      return;
    case 'poster':
      await handlePoster(ctx, who, intent, ev.forwarded, ev.messageId);
      return;
    case 'join': {
      const plan = await ctx.huddle.findPlanByCode(intent.code, memberRefFor(who));
      if (!plan) {
        await say(copy.unknownCode, 'join_unknown');
        return;
      }
      return join(ctx, who, plan, ev.profileName, say);
    }
    case 'vote_word':
    case 'cant_make_it':
    case 'running_late': {
      const planId = ctx.threads.currentPlan(who);
      if (!planId) {
        await say(copy.help(ctx.cfg.appLinkBase), 'help');
        return;
      }
      const payload: Payload =
        intent.kind === 'vote_word' ? { action: 'votemenu', planId } : intent.kind === 'cant_make_it' ? { action: 'out', planId } : { action: 'late', planId };
      return tap(ctx, who, payload, ev, say);
    }
    case 'tap':
      return tap(ctx, who, intent.payload, ev, say);
  }
}

type Say = (m: OutboundMessage | string, purpose: string, extra?: { allowOptedOut?: boolean }) => Promise<unknown>;

async function tap(ctx: FlowContext, who: PhoneHash, p: Payload, ev: MessageEvent, say: Say): Promise<void> {
  const now = ctx.clock.now();
  memberRefFor(who);
  if (p.action === 'stop') return stop(ctx, who, ev.at, say);
  if (p.action === 'poster') return handlePosterAnswer(ctx, who, p.answer, ev.messageId);
  if (p.action === 'ctr') return handleCounterDecision(ctx, who, p.bookingId, p.answer, ev.replyTo ?? '', ev.messageId);
  if (p.action === 'bk') {
    await say(copy.unsupported, 'unsupported'); // booking buttons are for venues only
    return;
  }

  const plan = await ctx.huddle.getPlan(p.planId);
  if (!plan) {
    await say(copy.unknownCode, 'join_unknown');
    return;
  }
  if (p.action === 'join') return join(ctx, who, plan, ev.profileName, say);

  const refs = ctx.contacts.refsFor(who);
  let memberRef: string | undefined;
  for (const r of refs) if (await ctx.huddle.isMember(plan.planId, r)) memberRef = r;
  if (!memberRef) {
    await say(copy.notInPlan, 'not_in_plan');
    return;
  }
  ctx.threads.touch(who, plan.planId, now);
  const occasion = occasionLabel(plan.occasion);

  switch (p.action) {
    case 'votemenu':
      if (await askAge(ctx, who, plan, memberRef, say)) return;
      return voteMenu(ctx, plan, memberRef, say);
    case 'pick': {
      const pitch = plan.pitches.find((x) => x.pitchId === p.pitchId);
      if (!pitch) return voteMenu(ctx, plan, memberRef, say);
      if (plan.status !== 'open') {
        await say(closedText(plan, occasion), 'vote_closed');
        return;
      }
      if (await askAge(ctx, who, plan, memberRef, say)) return;
      const detail = [pitch.area, pitch.pricePerHead ? `${pitch.pricePerHead} a head` : undefined].filter(Boolean).join(' · ') || occasion;
      const vb = (vote: Vote, title: string) => ({ id: encodePayload({ action: 'vote', planId: plan.planId, pitchId: pitch.pitchId, vote }), title });
      await say({ type: 'buttons', body: copy.votePrompt(pitch.placeName, detail), buttons: [vb('in', 'In'), vb('maybe', 'Maybe'), vb('pass', 'Pass')] }, 'vote_prompt');
      return;
    }
    case 'age': {
      // Only the person themselves reaches this: `memberRef` is theirs, and they are in the plan.
      if (p.answer !== 'later') {
        await ctx.huddle.setAge(memberRef, p.answer === 'yes');
        await say(p.answer === 'yes' ? copy.ageYes : copy.ageNo, 'age_saved');
      }
      ctx.threads.markAgeAsked(plan.planId, who, now);
      // On to the vote they were about to make. After the vote closed, the saved answer is the whole reply.
      if (plan.status === 'open' || p.answer === 'later') await voteMenu(ctx, plan, memberRef, say);
      return;
    }
    case 'vote': {
      const pitch = plan.pitches.find((x) => x.pitchId === p.pitchId);
      const r = await ctx.huddle.vote(plan.planId, memberRef, p.pitchId, p.vote);
      if (!r.ok) {
        if (r.reason === 'locked') await say(closedText(plan, occasion), 'vote_closed');
        else if (r.reason === 'out') await say(copy.cantMakeIt(occasion), 'vote_out');
        else await voteMenu(ctx, plan, memberRef, say);
        return;
      }
      await say(
        {
          type: 'buttons',
          body: copy.voteSaved(p.vote, pitch?.placeName ?? 'that spot', r.tally),
          buttons: [
            { id: encodePayload({ action: 'votemenu', planId: plan.planId }), title: 'Vote on another' },
            { id: encodePayload({ action: 'out', planId: plan.planId }), title: "Can't make it" },
          ],
        },
        'vote_saved',
      );
      return;
    }
    case 'out': {
      await ctx.huddle.cantMakeIt(plan.planId, memberRef);
      ctx.threads.markOut(plan.planId, who, true);
      await ctx.tilly.memberEvent({ type: 'cant_make_it', planId: plan.planId, memberRef, at: now });
      await say({ type: 'buttons', body: copy.cantMakeIt(occasion), buttons: [{ id: encodePayload({ action: 'back', planId: plan.planId }), title: "I'm back in" }] }, 'cant_make_it');
      return;
    }
    case 'back': {
      const r = await ctx.huddle.rejoin(plan.planId, memberRef);
      if (!r.ok) {
        await say(copy.planClosed(occasion), 'plan_closed');
        return;
      }
      ctx.threads.markOut(plan.planId, who, false);
      if (r.waitingPosition) {
        await say(copy.waitingInLine(occasion, r.waitingPosition), 'waiting_in_line');
        return;
      }
      await ctx.tilly.memberEvent({ type: 'back_in', planId: plan.planId, memberRef, at: now });
      await say(copy.backIn(occasion), 'back_in');
      await askAge(ctx, who, plan, memberRef, say);
      return;
    }
    case 'late':
      await ctx.tilly.memberEvent({ type: 'running_late', planId: plan.planId, memberRef, at: now });
      await say(copy.runningLate, 'running_late');
      return;
  }
}

async function join(ctx: FlowContext, who: PhoneHash, plan: PlanSummary, firstName: string | undefined, say: Say): Promise<void> {
  const now = ctx.clock.now();
  const occasion = occasionLabel(plan.occasion);
  const ref = memberRefFor(who);
  const r = await ctx.huddle.join(plan.planId, ref, firstName);
  if (!r.ok) {
    await say(r.reason === 'full' ? copy.planFull : r.reason === 'not_found' ? copy.unknownCode : r.reason === 'approval_needed' ? copy.notInPlan : copy.planClosed(occasion), 'join_refused');
    return;
  }
  // The person asked to join by sending JOIN (or tapping "I'm in"); the reply says what we send and how to stop.
  if (!ctx.consent.has(who, 'wa_plan_updates')) {
    ctx.consent.record({ subject: who, kind: 'wa_plan_updates', granted: true, source: 'whatsapp_reply', noticeVersion: NOTICE_VERSIONS.join, at: now });
  }
  ctx.threads.add(plan.planId, who, now, plan.windowEnd);
  ctx.threads.markOut(plan.planId, who, false);
  if (!r.alreadyIn) await ctx.tilly.memberEvent({ type: 'joined', planId: plan.planId, memberRef: ref, at: now });
  if (r.waitingPosition) {
    await say(copy.waitingInLine(occasion, r.waitingPosition), 'waiting_in_line');
    return;
  }
  const buttons = [
    { id: encodePayload({ action: 'votemenu', planId: plan.planId }), title: 'Vote now' },
    { id: encodePayload({ action: 'out', planId: plan.planId }), title: "Can't make it" },
  ];
  await say(
    { type: 'buttons', body: r.alreadyIn ? copy.alreadyIn(occasion) : copy.joined(firstName, occasion, planWhen(plan, ctx.cfg.timeZone)), buttons },
    r.alreadyIn ? 'already_in' : 'joined',
  );
  // Asked at once, not only at "Vote now": an answer nobody gave keeps the whole group from an 18+ place.
  await askAge(ctx, who, plan, ref, say);
}

/**
 * "Are you 18 or older?", asked of someone who has not said so when the plan has an 18+ place. Returns true
 * when it asked, so the vote waits for a tap. Asked again until they tap a button, then not again on this plan.
 * Silence, "Not now" and "No" all leave them not confirmed.
 */
async function askAge(ctx: FlowContext, who: PhoneHash, plan: PlanSummary, memberRef: string, say: Say): Promise<boolean> {
  if (plan.status !== 'open' || ctx.threads.ageAsked(plan.planId, who)) return false;
  if (!(await ctx.huddle.ageNeeded(plan.planId, memberRef))) return false;
  const button = (answer: 'yes' | 'no' | 'later', title: string) => ({ id: encodePayload({ action: 'age', planId: plan.planId, answer }), title });
  await say({ type: 'buttons', body: copy.ageAsk, buttons: [button('yes', "I'm 18 or older"), button('no', "No, I'm under 18"), button('later', 'Not now')] }, 'age_ask');
  return true;
}

/** The reply to a vote after the vote closed. An event that was called off is never "on". */
function closedText(plan: PlanSummary, occasion: string): string {
  if (plan.calledOff) return copy.voteCalledOff(plan.calledOff.name, plan.calledOff.how);
  return plan.winner ? copy.voteLocked(plan.winner.placeName) : copy.planClosed(occasion);
}

async function voteMenu(ctx: FlowContext, plan: PlanSummary, memberRef: string, say: Say): Promise<void> {
  const occasion = occasionLabel(plan.occasion);
  if (plan.status !== 'open') {
    await say(closedText(plan, occasion), 'vote_closed');
    return;
  }
  if (!plan.pitches.length) {
    await say(copy.noPitches, 'no_pitches');
    return;
  }
  const mine = await ctx.huddle.memberVotes(plan.planId, memberRef);
  const label = { in: 'You: in', maybe: 'You: maybe', pass: 'You: pass' } as const;
  const rows = plan.pitches.slice(0, 10).map((x) => ({
    id: encodePayload({ action: 'pick', planId: plan.planId, pitchId: x.pitchId }),
    title: fit(x.placeName, 24),
    description: fit([x.area, x.pricePerHead, mine[x.pitchId] ? label[mine[x.pitchId]!] : 'Not voted yet'].filter(Boolean).join(' · '), 72),
  }));
  const left = plan.pitches.filter((x) => !mine[x.pitchId]).length;
  const more = plan.pitches.length > 10 ? ' See all spots in the app.' : '';
  await say({ type: 'list', body: copy.voteMenu(occasion, left) + more, buttonLabel: 'See spots', sections: [{ rows }] }, 'vote_menu');
}

async function stop(ctx: FlowContext, who: PhoneHash, sentAt: Date, say: Say): Promise<void> {
  const now = ctx.clock.now();
  ctx.optOut.add(who, sentAt);
  ctx.consent.withdrawAll(who, 'whatsapp_reply', NOTICE_VERSIONS.stop, now);
  ctx.pendingPosters.take(who);
  await say(copy.stopped, 'stop_confirm', { allowOptedOut: true });
  await ctx.tilly.memberEvent({ type: 'opted_out', memberRef: memberRefFor(who), at: now });
}

async function start(ctx: FlowContext, who: PhoneHash, sentAt: Date, say: Say): Promise<void> {
  const now = ctx.clock.now();
  if (!ctx.optOut.lift(who, sentAt)) return; // sent before the STOP, delivered after it: the STOP stands
  ctx.consent.record({ subject: who, kind: 'wa_plan_updates', granted: true, source: 'whatsapp_reply', noticeVersion: NOTICE_VERSIONS.join, at: now });
  await say(copy.started, 'start_confirm');
}
