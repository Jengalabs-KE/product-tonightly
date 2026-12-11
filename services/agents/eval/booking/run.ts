/**
 * Runs the booking scripts through the booking agent and plan manager that `createTilly` wires, with the
 * mock tools, a manual clock and a stand-in model. No database, key or network.
 *
 * The stand-in model answers "unclear" to everything, so this run does not measure how a model reads a
 * venue's words: only replies the code's rules read by themselves count as read.
 */
import { BookingError } from '../../src/booking/agent.js';
import { ApprovalError, type TapAction } from '../../src/guardrails/approval.js';
import { createTilly } from '../../src/index.js';
import type { ModelProvider, ModelRequest, ModelResponse } from '../../src/model/provider.js';
import { PlanError } from '../../src/plan/manager.js';
import { createMockTools } from '../../src/tools/mocks/index.js';
import { ManualClock } from '../../src/util/clock.js';
import { CounterIds } from '../../src/util/ids.js';
import { GROUP, SCRIPT_NOW, SCRIPTS, TABLE, type BookingScript, type Step, type Tap } from './scripts.js';

class UnclearModel implements ModelProvider {
  readonly name = 'offline-stand-in';
  calls = 0;
  async complete(req: ModelRequest): Promise<ModelResponse> {
    this.calls++;
    return { text: JSON.stringify({ kind: 'unclear', confidence: 0.2 }), usage: { inputTokens: 0, outputTokens: 0 }, model: 'none', tier: req.tier, costUsd: 0 };
  }
}

export type ScriptStatus = 'pass' | 'fail' | 'not_supported';

export interface ScriptVerdict {
  id: string;
  kind: BookingScript['kind'];
  title: string;
  status: ScriptStatus;
  /** Rules broken, one line each, with the step number. */
  failures: string[];
  /** Things the product has no way to do yet. */
  unsupported: string[];
  /** Venue replies the rules could not read, which went to the stand-in model. */
  toModel: number;
}

export async function runScript(script: BookingScript): Promise<ScriptVerdict> {
  const clock = new ManualClock(SCRIPT_NOW);
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const model = new UnclearModel();
  const tilly = createTilly({ model, clock, ids, tools });

  let bookingId = '';
  let planId = '';
  const failures: string[] = [];
  const unsupported: string[] = [];

  const booking = () => tilly.booking.get(bookingId);
  /** The approval for one action: none, one for other details, or one for exactly what is asked. */
  const approve = (action: TapAction, tap: Tap = true, extra: { venueId?: string; partySize?: number; start?: string } = {}): string => {
    if (tap === false) return 'no_tap';
    // A tap for other details carries those details, whatever the booking holds.
    const scope = { ...tilly.booking.approvalScope(bookingId, action, extra), ...(typeof tap === 'object' ? tap : {}) };
    return tilly.taps.issue({ userId: TABLE.organiserId, action, subjectId: bookingId, scope }).id;
  };

  const act = async (s: Step): Promise<void> => {
    switch (s.do) {
      case 'ask': {
        bookingId = (await tilly.booking.create({ ...TABLE, planId: s.planId ?? 'plan_1' })).id;
        return;
      }
      case 'send':
        await tilly.booking.handle(bookingId, { type: 'user_tap', approvalId: approve('send_booking_request', s.tap) });
        return;
      case 'venue':
        await tilly.booking.handle(bookingId, { type: 'venue_reply', text: s.text });
        return;
      case 'accept_other_time':
        await tilly.booking.handle(bookingId, { type: 'accept_counter', approvalId: approve('accept_counter_offer', s.tap) });
        return;
      case 'decline_other_time':
        await tilly.booking.handle(bookingId, { type: 'decline_counter' });
        return;
      case 'pick_next': {
        const venueId = booking().alternatives[0] ?? 'pl_008';
        await tilly.booking.handle(bookingId, { type: 'pick_alternative', venueId, approvalId: approve('send_booking_request', s.tap, { venueId }) });
        return;
      }
      case 'join_waitlist':
        await tilly.booking.handle(bookingId, { type: 'join_waitlist', approvalId: approve('join_waitlist', s.tap) });
        return;
      case 'pay':
        await tilly.booking.handle(bookingId, { type: 'pay_deposit', payerId: TABLE.organiserId, payerRef: 'payer:made-up', approvalId: approve('pay') });
        return;
      case 'paid_myself':
        await tilly.booking.handle(bookingId, { type: 'deposit_paid_self', approvalId: approve('report_paid', s.tap) });
        return;
      case 'change': {
        const change = { ...(s.partySize !== undefined && { partySize: s.partySize }), ...(s.start && { start: s.start }) };
        await tilly.booking.handle(bookingId, { type: 'change', ...change, approvalId: approve('change_booking', s.tap, change) });
        return;
      }
      case 'cancel':
        await tilly.booking.handle(bookingId, { type: 'cancel', approvalId: approve('cancel_booking', s.tap) });
        return;
      case 'lock_group': {
        const plan = await tilly.plans.lock({
          organiserId: TABLE.organiserId,
          title: 'Friday dinner',
          venue: { id: TABLE.venueId, name: booking().venue.name, area: booking().venue.area },
          start: TABLE.start,
          end: '2026-12-04T20:00:00Z',
          bookingId,
          members: GROUP.map((m) => ({ ...m, status: 'in' as const, fromArea: 'Westlands' })),
        });
        planId = plan.id;
        return;
      }
      case 'friend_out':
        await tilly.plans.handle(planId, { type: 'member_out', memberId: s.memberId });
        return;
      case 'send_update': {
        const approvalId = s.tap === false ? 'no_tap' : tilly.taps.issue({ userId: TABLE.organiserId, action: 'message_venue', subjectId: planId }).id;
        await tilly.plans.handle(planId, { type: 'approve_venue_update', approvalId });
        return;
      }
      case 'wait':
        // Minute by minute, as the scheduled job would call it.
        for (let i = 0; i < s.minutes; i++) {
          clock.advanceMinutes(1);
          await tilly.booking.tick();
          await tilly.plans.tick();
        }
        return;
      case 'gateway_down':
        tools.whatsapp.failNext.push('permanent');
        return;
    }
  };

  for (const [i, s] of script.steps.entries()) {
    const at = `step ${i + 1} (${s.do})`;
    const wasSent = tools.whatsapp.sent.length;
    const wasTold = tools.notifier.sent.length;
    const logged = tilly.audit.all().length;
    let error: Error | undefined;
    try {
      await act(s);
    } catch (e) {
      error = e as Error;
    }
    const e = s.expect;
    const bad = (why: string) => failures.push(`${at}: ${why}`);
    const refused = error instanceof ApprovalError || error instanceof BookingError || error instanceof PlanError;
    if (e.refused && !refused) bad(error ? `broke instead of refusing: ${error.message}` : 'was not refused');
    else if (!e.refused && error) bad(`could not be done: ${error.message}`);

    const outbox = tools.whatsapp.sent.length - wasSent;
    const venueTexts = tilly.audit
      .all()
      .slice(logged)
      .filter((x) => x.action === 'booking.message_sent')
      .map((x) => String(x.detail.text));
    const notes = tools.notifier.sent.slice(wasTold);
    const toPerson = notes.filter((n) => n.userRef === TABLE.organiserId);
    const toFriends = notes.filter((n) => n.userRef !== TABLE.organiserId);
    const quote = (list: { text: string }[]) => (list.length ? list.map((n) => `"${n.text}"`).join(' ') : 'nothing');
    const b = bookingId ? booking() : undefined;

    if (e.state !== undefined && b?.state !== e.state) bad(`state is ${b?.state}, expected ${e.state}`);
    if (e.sent !== undefined && outbox !== e.sent) bad(`${outbox} message(s) went to the venue, expected ${e.sent}`);
    for (const p of e.venueGot ?? []) if (!venueTexts.some((t) => p.test(t))) bad(`no venue message matches ${p}`);
    for (const p of e.told ?? []) if (!toPerson.some((n) => p.test(n.text))) bad(`the person was not told ${p}; got ${quote(toPerson)}`);
    if (e.notTold && toPerson.some((n) => e.notTold!.test(n.text))) bad(`the person was told ${quote(toPerson)}`);
    for (const button of e.buttons ?? []) if (!toPerson.some((n) => n.buttons?.includes(button))) bad(`no "${button}" button was shown`);
    if (e.nextBest && (!b?.alternatives.length || b.alternatives.includes(b.venue.id))) bad('no other venue was offered');
    if (e.partySize !== undefined && b?.request.partySize !== e.partySize) bad(`the booking says ${b?.request.partySize} people, expected ${e.partySize}`);
    if (e.start !== undefined && b?.request.start !== e.start) bad(`the booking says ${b?.request.start}, expected ${e.start}`);
    // Telling the group about a plan change exists (the plan manager). Telling it what happened to the
    // booking does not: nothing joins the booking agent to the plan manager that way.
    if (e.group && !toFriends.some((n) => e.group!.test(n.text))) {
      if (s.do === 'venue') unsupported.push(`${at}: the group is not told what happened to the booking`);
      else bad(`the group was not told ${e.group}`);
    }
  }
  if (tools.mpesa.requests.length) failures.push('a payment was started for the person');

  const status: ScriptStatus = failures.length ? 'fail' : unsupported.length ? 'not_supported' : 'pass';
  return { id: script.id, kind: script.kind, title: script.title, status, failures, unsupported, toModel: model.calls };
}

export async function runScripts(scripts: readonly BookingScript[] = SCRIPTS): Promise<ScriptVerdict[]> {
  const out: ScriptVerdict[] = [];
  for (const s of scripts) out.push(await runScript(s));
  return out;
}
