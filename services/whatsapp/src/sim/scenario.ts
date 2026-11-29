import { formatTime, MINUTE } from '../util/clock.js';
import { createDemo, type Demo, describe, PEOPLE, PLAN, VENUES } from './demo.js';

/**
 * Plays a whole Plan through the real webhook receiver and sender, with the Graph API, the
 * Huddle engine, Tilly and the discovery queue mocked:
 * invite → join → votes → reminder → It's on → venue booking (with a counter-offer) →
 * confirmation → poster forward → reminder before the plan → STOP. A second scenario shows
 * the wa.me fallback for a venue that has not opted in.
 */
export interface Line {
  at: string;
  kind: 'in' | 'out' | 'system' | 'agent' | 'queue' | 'step';
  who: string;
  text: string;
}

export interface SimResult {
  lines: Line[];
  checks: Record<string, boolean>;
  cost: ReturnType<Demo['gw']['costReport']>;
}

function names(d: Demo): Map<string, string> {
  return new Map<string, string>([
    [PEOPLE.wanjiru.phone, 'Wanjiru'],
    [PEOPLE.amani.phone, 'Amani'],
    [PEOPLE.brian.phone, 'Brian'],
    [VENUES.saffron.phone, 'Saffron Yard'],
    [VENUES.mercato.phone, 'Mercato Verde'],
    [d.cfg.displayNumber, 'Tonightly'],
  ]);
}

class Recorder {
  readonly lines: Line[] = [];
  private seenOut = 0;
  private seenBooking = 0;
  private seenMember = 0;
  private seenQueue = 0;
  constructor(private readonly d: Demo, private readonly who: Map<string, string>) {}
  private at(): string {
    return formatTime(this.d.clock.now(), this.d.cfg.timeZone);
  }
  step(text: string) {
    this.flush();
    this.lines.push({ at: this.at(), kind: 'step', who: '', text });
  }
  system(text: string) {
    this.flush();
    this.lines.push({ at: this.at(), kind: 'system', who: '', text });
  }
  inbound(phone: string, text: string) {
    this.lines.push({ at: this.at(), kind: 'in', who: this.who.get(phone) ?? 'someone', text });
  }
  flush() {
    for (const s of this.d.graph.sent.slice(this.seenOut)) this.lines.push({ at: this.at(), kind: 'out', who: this.who.get(s.to) ?? 'someone', text: describe(s.body) });
    this.seenOut = this.d.graph.sent.length;
    const ev = [...this.d.tilly.memberEvents.slice(this.seenMember), ...this.d.tilly.bookingEvents.slice(this.seenBooking)];
    this.seenMember = this.d.tilly.memberEvents.length;
    this.seenBooking = this.d.tilly.bookingEvents.length;
    for (const e of ev) {
      const { type, at: _at, ...rest } = e as { type: string; at: Date } & Record<string, unknown>;
      void _at;
      const detail = Object.entries(rest)
        .filter(([k]) => k !== 'memberRef' && k !== 'byMemberRef')
        .map(([k, v]) => `${k}=${v instanceof Date ? v.toISOString() : String(v)}`)
        .join(' ');
      this.lines.push({ at: this.at(), kind: 'agent', who: 'Tilly agents', text: `${type} ${detail}`.trim() });
    }
    for (const q of this.d.discovery.items.slice(this.seenQueue)) {
      this.lines.push({ at: this.at(), kind: 'queue', who: 'Discovery queue', text: `poster candidate ${q.media.storageKey} (${q.media.bytes} bytes), caption "${q.caption ?? ''}"` });
    }
    this.seenQueue = this.d.discovery.items.length;
  }
}

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('demo poster bytes, not a real image')]);

export async function runFullPlan(): Promise<SimResult> {
  const d = createDemo();
  const rec = new Recorder(d, names(d));
  const W = PEOPLE.wanjiru.phone;
  const A = PEOPLE.amani.phone;
  const B = PEOPLE.brian.phone;
  const V = VENUES.saffron.phone;
  const say = async (phone: string, text: string, name?: string) => {
    rec.inbound(phone, text);
    await d.say(phone, text, name);
    rec.flush();
  };
  const tap = async (phone: string, id: string, title: string, template = false) => {
    rec.inbound(phone, `(taps "${title}")`);
    if (template) await d.tapTemplate(phone, id, title);
    else await d.tap(phone, id, title);
    rec.flush();
  };
  const pick = async (phone: string, id: string, title: string) => {
    rec.inbound(phone, `(picks "${title}")`);
    await d.pick(phone, id, title);
    rec.flush();
  };

  rec.step('1. Invite. Wanjiru starts a Friday dinner plan in the app and shares the link. The link page opens WhatsApp with "JOIN K7Q2XD" typed in.');
  await say(W, `JOIN ${PLAN.code}`, PEOPLE.wanjiru.name);
  await say(A, `JOIN ${PLAN.code}`, PEOPLE.amani.name);
  rec.system('Brian turned on WhatsApp updates in the app last week. Wanjiru adds him from her crew, so he gets the invite template.');
  d.gw.registerContact({ memberRef: 'app:user_brian', phone: B, consent: ['wa_plan_updates'], noticeVersion: 'app-wa-v1' });
  await d.gw.sendPlanInvite(PLAN.planId, 'app:user_brian');
  rec.flush();
  d.clock.advance(5 * MINUTE);
  await tap(B, `v1:join:${PLAN.planId}`, "I'm in", true);

  rec.step('2. Scope guard. Amani asks something that is not about the plan.');
  await say(A, 'Can you help me write my CV?');
  await say(A, 'any rooftop bars open late in Westlands?');

  rec.step('3. Votes, with a list and buttons.');
  d.clock.advance(10 * MINUTE);
  await tap(W, `v1:votemenu:${PLAN.planId}`, 'Vote now');
  await pick(W, `v1:pick:${PLAN.planId}:pitch_a`, 'Saffron Yard');
  await tap(W, `v1:vote:${PLAN.planId}:pitch_a:in`, 'In');
  await pick(W, `v1:pick:${PLAN.planId}:pitch_b`, 'Mercato Verde');
  await tap(W, `v1:vote:${PLAN.planId}:pitch_b:maybe`, 'Maybe');
  await tap(A, `v1:votemenu:${PLAN.planId}`, 'Vote now');
  await pick(A, `v1:pick:${PLAN.planId}:pitch_a`, 'Saffron Yard');
  await tap(A, `v1:vote:${PLAN.planId}:pitch_a:in`, 'In');

  rec.step('4. Vote reminder at 50% of the time to the deadline, only to people who have not voted (Brian).');
  d.clock.set('2026-12-04T12:00:00Z');
  await d.gw.sendVoteReminders(PLAN.planId);
  rec.flush();
  await tap(B, `v1:votemenu:${PLAN.planId}`, 'Vote now', true);
  await pick(B, `v1:pick:${PLAN.planId}:pitch_a`, 'Saffron Yard');
  await tap(B, `v1:vote:${PLAN.planId}:pitch_a:pass`, 'Pass');
  await pick(B, `v1:pick:${PLAN.planId}:pitch_c`, "Kiko's Kitchen");
  await tap(B, `v1:vote:${PLAN.planId}:pitch_c:in`, 'In');

  rec.step("5. It's on. The Huddle engine locks the plan (the mock picks the spot with most In votes).");
  d.clock.set('2026-12-04T12:15:00Z');
  const winner = d.huddle.lock(PLAN.planId);
  rec.system(`Huddle engine: winner ${winner?.placeName}`);
  await d.gw.notifyItsOn(PLAN.planId, PLAN.slot);
  rec.flush();

  rec.step('6. Venue booking. Saffron Yard opted in through the venue claim flow. Wanjiru taps "Book" in the app; Tilly asks the venue.');
  d.gw.registerVenueOptIn({ venueId: VENUES.saffron.venueId, name: VENUES.saffron.name, phone: V, method: 'venue_claim_flow', recordedBy: 'claim_demo', evidenceRef: 'claim_demo' });
  const req = await d.gw.requestBooking({
    bookingId: 'bk_demo',
    planId: PLAN.planId,
    venueId: VENUES.saffron.venueId,
    placeName: VENUES.saffron.name,
    venuePublicPhone: V,
    partySize: 3,
    slot: PLAN.slot,
    windowStart: PLAN.windowStart,
    windowEnd: PLAN.windowEnd,
    guestFirstName: 'Wanjiru',
    organiserRef: d.ref(W),
    approvedAt: d.clock.now(),
  });
  rec.system(`booking route: ${req.route}`);
  rec.flush();
  d.clock.advance(12 * MINUTE);
  await say(V, "Sorry we're full at 8, we can do 9pm");
  d.clock.advance(3 * MINUTE);
  await tap(W, 'v1:ctr:bk_demo:accept', 'Take it', true);
  d.clock.advance(4 * MINUTE);
  await tap(V, 'v1:bk:bk_demo:yes', 'Yes');

  rec.step('7. Poster. Amani forwards an event poster she got in a group chat.');
  d.graph.addMedia('900000000000001', JPEG, 'image/jpeg');
  d.clock.advance(30 * MINUTE);
  rec.inbound(A, '(forwards a poster: "Afro night Sat! Call 0700 000 000 for tables")');
  await d.deliver(d.inbound.image(A, '900000000000001', d.clock.now(), { caption: 'Afro night Sat! Call 0700 000 000 for tables', forwarded: true }));
  rec.flush();
  await tap(A, 'v1:poster:yes', 'Yes, use it');

  rec.step('8. Reminder 2 hours before the plan (utility template: free while the person wrote to us in the last 24 hours, about KES 0.52 otherwise).');
  const booked = d.gw.ctx.bookings.get('bk_demo')!;
  d.clock.set(new Date(booked.slot.getTime() - 2 * 60 * MINUTE));
  await d.gw.sendPlanReminder(PLAN.planId, VENUES.saffron.name, booked.slot, 'https://tonightly.example/d/saffron-yard');
  rec.flush();
  d.clock.advance(70 * MINUTE);
  await tap(A, `v1:late:${PLAN.planId}`, 'Running late', true);

  rec.step('9. STOP. Brian opts out; nothing more is sent to him.');
  await say(B, 'STOP');
  const after = await d.gw.sendVoteReminders(PLAN.planId);
  rec.flush();

  const cost = d.gw.costReport();
  rec.system(
    `Cost meter (${cost.day}): ${cost.counts.utility} utility, ${cost.counts.marketing} marketing, ${cost.counts.service} service; ` +
      `about US$${cost.spentUsd.toFixed(4)} of US$${cost.budgetUsd} (${cost.percent}%).`,
  );

  const sentToVenue = d.graph.to(V);
  const checks = {
    everyoneJoined: (await Promise.all([W, A, B].map((p) => d.huddle.isMember(PLAN.planId, d.ref(p))))).every(Boolean),
    offTopicRefused: d.graph.to(A).some((s) => describe(s.body).startsWith('I can only help with your Tonightly plans')),
    votesRecorded: Object.keys(await d.huddle.memberVotes(PLAN.planId, d.ref(B))).length === 2,
    itsOnSent: d.graph.sent.some((s) => describe(s.body).startsWith("It's on")),
    venueToldItIsAI: sentToVenue.every((s) => /\bAI\b/.test(describe(s.body))),
    counterOfferAccepted: d.tilly.bookingEvents.some((e) => e.type === 'counter_accepted'),
    bookingConfirmed: booked.state === 'confirmed' && booked.slot.toISOString() === '2026-12-04T18:00:00.000Z',
    posterQueued: d.discovery.items.length === 1 && !d.discovery.items[0]!.caption?.includes('0700'),
    reminderSent: d.graph.sent.some((s) => describe(s.body).startsWith('Reminder:')),
    stopHonoured: d.gw.ctx.optOut.has(d.hash(B)) && after.length === 0 && describe(d.graph.last(B)!.body).includes("won't get any more"),
    withinVenueMessageCap: sentToVenue.length <= 6,
  };
  return { lines: rec.lines, checks, cost };
}

export async function runFallback(): Promise<SimResult> {
  const d = createDemo();
  const rec = new Recorder(d, names(d));
  rec.step('Fallback. Mercato Verde has not opted in, so Tonightly sends it nothing. Wanjiru gets a wa.me link with the request written for her to send herself.');
  const r = await d.gw.requestBooking({
    bookingId: 'bk_fallback',
    planId: PLAN.planId,
    venueId: VENUES.mercato.venueId,
    placeName: VENUES.mercato.name,
    venuePublicPhone: VENUES.mercato.phone,
    partySize: 4,
    slot: PLAN.slot,
    windowStart: PLAN.windowStart,
    windowEnd: PLAN.windowEnd,
    guestFirstName: 'Wanjiru',
    organiserRef: d.ref(PEOPLE.wanjiru.phone),
    approvedAt: d.clock.now(),
  });
  if (r.route === 'deeplink') {
    rec.system(`route: deeplink (${r.reason})`);
    rec.system(`link: ${r.url}`);
    rec.system(`text: ${r.text}`);
  } else rec.system(`route: ${r.route}`);
  rec.flush();
  return {
    lines: rec.lines,
    checks: { deepLinkOffered: r.route === 'deeplink', nothingSentToVenue: d.graph.to(VENUES.mercato.phone).length === 0 },
    cost: d.gw.costReport(),
  };
}
