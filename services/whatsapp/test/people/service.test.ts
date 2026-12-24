import { describe, expect, it } from 'vitest';
import { PeopleStore } from '../../src/people/store.js';
import { CREW, CUTOFF, LOCK_TIME, count, createPeopleDemo, friendJoins, openPlan, tapAs } from './support.js';

const W = CREW.wanjiru;
const B = CREW.brian;
const A = CREW.amani;

describe('taps are checked, never trusted', () => {
  it('a made-up or damaged button id changes nothing and sends nothing', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    const before = JSON.stringify(d.session());
    const n = d.graph.sent.length;
    for (const id of ['v1:pp:', 'v1:pp:zzz', 'v1:pp:vote', `v1:pp:vote:${s.id}`, `v1:pp:vote:${s.id}:`, `v1:pp:book:${s.id}:extra`, `v1:pp:nope:${s.id}`, 'v1:pp:cy:bad id', `v1:pp:cy:${'a'.repeat(70)}`, 'v1:pp:book:../../etc'])
      await d.tapId(B.phone, id);
    expect(JSON.stringify(d.session())).toBe(before);
    expect(d.graph.sent.length).toBe(n);
  });

  it('a tap for a plan the person is not in, or that does not exist, is refused quietly', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    const n = d.graph.sent.length;
    await tapAs(d, A.phone, { action: 'cy', sessionId: s.id });
    await tapAs(d, A.phone, { action: 'vote', sessionId: s.id, optionId: 'saffron-yard' });
    await tapAs(d, A.phone, { action: 'cy', sessionId: 'pdoesnotexist' });
    expect(d.graph.sent.length).toBe(n);
    expect(d.session().participants[d.hash(A.phone)]).toBeUndefined();
  });

  it("a friend cannot use the organiser's buttons even with the right id", async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    for (const action of ['cancel', 'lock', 'tilly', 'other', 'book', 'walk'] as const) await tapAs(d, B.phone, { action, sessionId: s.id });
    await tapAs(d, B.phone, { action: 'pick', sessionId: s.id, optionId: 'mercato-verde' });
    expect(d.session().status).toBe('collecting');
    expect(d.session().winnerId).toBeUndefined();
    expect(d.booking.requests).toHaveLength(0);
  });

  it('a venue number that writes "plan dinner" is not taken for a plan organiser', async () => {
    const d = createPeopleDemo();
    d.gw.registerVenueOptIn({ venueId: 'venue_saffron', name: 'Saffron Yard', phone: '15550100900', method: 'phone_call', recordedBy: 'ops-test', evidenceRef: 'call-1' });
    await d.say('15550100900', 'start planning dinner Friday at 8');
    expect(d.sessions()).toHaveLength(0);
  });
});

describe('what people type cannot put other people\'s data in a message', () => {
  it('a place idea is cleaned: no phone number, link or email reaches the list or the crew', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d, "start planning dinner Friday at 8, take everyone's suggestions");
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await d.say(B.phone, 'add Mama Rocks 0712345678 https://evil.example/x me@evil.example');
    const names = d.session().options.map((o) => o.name);
    expect(names).toContain('Mama Rocks');
    expect(names.join(' ')).not.toMatch(/\d{5}|https?:|@/);
  });

  it('no phone number and no message text is written to the logs', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d, "start planning dinner Friday at 8, take everyone's suggestions");
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await d.say(B.phone, 'add Secret Spot Behind The Station');
    await d.say(B.phone, 'my budget is 3000 and no pork please');
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    const logs = JSON.stringify(d.logger.entries);
    for (const f of [W, B]) expect(logs).not.toContain(f.phone);
    expect(logs).not.toMatch(/Secret Spot|no pork|budget is 3000/);
  });

  it('what a friend says in private is not shown to the organiser or the crew', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await d.say(B.phone, 'my budget is 1500 and I do not eat pork');
    await d.say(W.phone, "who's in");
    const all = d.graph.sent.map((m) => JSON.stringify(m.body)).join('\n');
    expect(all).not.toMatch(/1500|pork/);
  });
});

describe('time', () => {
  it('a timer run twice at the same time sends nothing the second time', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await d.advanceTo(CUTOFF);
    const n = d.graph.sent.length;
    await d.gw.tick();
    await d.gw.tick();
    expect(d.graph.sent.length).toBe(n);
    await d.advanceTo(LOCK_TIME);
    const m = d.graph.sent.length;
    await d.gw.tick();
    expect(d.graph.sent.length).toBe(m);
  });

  it('the reminder goes once, to people who are in, before the plan and not after it', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await friendJoins(d, A.phone, A.name, s.code, s.id);
    await tapAs(d, A.phone, { action: 'out', sessionId: s.id });
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    const isReminder = (m: { body: unknown }) => /Reminder:|"name":"plan_reminder"/.test(JSON.stringify(m.body));
    await d.advanceTo('2026-12-04T13:50:00Z');
    expect(d.sentTo(B.phone).filter(isReminder)).toHaveLength(0);
    await d.advanceTo('2026-12-04T14:05:00Z'); // 5pm, three hours before
    await d.advanceTo('2026-12-04T15:00:00Z');
    expect(d.sentTo(B.phone).filter(isReminder)).toHaveLength(1);
    expect(d.sentTo(W.phone).filter(isReminder)).toHaveLength(1);
    expect(d.sentTo(A.phone).filter(isReminder)).toHaveLength(0);
    await d.advanceTo('2026-12-04T18:00:00Z');
    expect(d.sentTo(B.phone).filter(isReminder)).toHaveLength(1);
  });

  it('a plan that closes near its start says so to the organiser, then goes on without asking them', async () => {
    const d = createPeopleDemo({ start: '2026-12-04T16:10:00Z' }); // Friday 7:10pm
    await d.say(W.phone, 'start planning dinner today at 8', W.name);
    await d.advanceTo('2026-12-04T16:30:00Z');
    const s = d.session();
    await tapAs(d, W.phone, { action: 'cy', sessionId: s.id });
    expect(d.texts(W.phone).join('\n')).toContain("I'll count the votes at 7:50pm and lock the pick straight away, because it starts soon after.");
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await d.advanceTo('2026-12-04T16:50:00Z');
    expect(d.texts(W.phone).at(-1)).toMatch(/^It's on: .*\n.*\nIt starts soon, so I locked it straight away\. Book a table\?/);
    expect(d.texts(B.phone).at(-1)).toMatch(/^It's on: /);
    expect(d.texts(B.phone).at(-1)).not.toContain('Book a table');
    expect(d.texts(W.phone).join('\n')).not.toMatch(/ask you to confirm|If I don't hear from you/);
  });

  it('a late joiner after the lock is asked the notice, then told it is on: two messages', async () => {
    const d = createPeopleDemo();
    await openPlan(d);
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    const s = d.session();
    await d.say(B.phone, `JOIN ${s.code}`, B.name);
    expect(d.texts(B.phone)).toHaveLength(1);
    await tapAs(d, B.phone, { action: 'cy', sessionId: s.id });
    expect(d.texts(B.phone)).toHaveLength(2);
    expect(d.texts(B.phone)[1]).toContain("You're in. It's on: Saffron Yard");
    expect(d.people.summary(d.session()).in).toBe(2);
  });

  it('changing the time after "It\'s on" tells the people who are in; the machine stays within the cap', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    await d.say(W.phone, 'change time to 9pm');
    expect(d.session().startsAt).toBe('2026-12-04T18:00:00.000Z');
    const last = JSON.stringify(d.sentTo(B.phone).at(-1)!.body);
    expect(last).toContain('its_on'); // Brian's window is closed: the approved template, with the new time
    expect(last).toContain('9pm');
    expect(JSON.stringify(d.sentTo(W.phone).at(-1)!.body)).toContain('Change of plan'); // the organiser's window is open
    expect(count(d, B.phone)).toBeLessThanOrEqual(4);
  });

  it('the organiser has a larger but real limit: it cannot be made to send without end', async () => {
    const d = createPeopleDemo();
    await openPlan(d);
    for (let i = 0; i < 40; i++) await d.say(W.phone, "who's in");
    expect(count(d, W.phone)).toBeLessThanOrEqual(12);
  });

  it('when the organiser\'s 24-hour window is closed at the cutoff no prompt can be sent (no template yet): the leader is locked 15 minutes later and "book" typed still works', async () => {
    const d = createPeopleDemo();
    await openPlan(d);
    const before = count(d, W.phone);
    await d.advanceTo(CUTOFF);
    expect(count(d, W.phone)).toBe(before); // nothing went: free text is not allowed outside the window
    expect(d.session().status).toBe('deciding');
    await d.advanceTo(LOCK_TIME);
    expect(d.session().status).toBe('on');
    const last = d.sentTo(W.phone).at(-1)!.body as { type: string; template?: { name: string } };
    expect(last.template?.name).toBe('its_on');
    await d.say(W.phone, 'book it');
    expect(d.booking.requests).toHaveLength(1);
  });

  it('the organiser who writes anything while the plan waits for them gets the decision prompt they missed', async () => {
    const d = createPeopleDemo();
    await openPlan(d);
    await d.advanceTo(CUTOFF);
    expect(d.session().status).toBe('deciding');
    await d.say(W.phone, 'hi');
    const last = d.texts(W.phone).at(-1)!;
    expect(last).toContain('Saffron Yard');
    expect(last).toContain("[Book] [Pick another] [We'll walk in]");
    await tapAs(d, W.phone, { action: 'book', sessionId: d.session().id });
    expect(d.booking.requests).toHaveLength(1);
  });
});

describe('state, retention and deletion', () => {
  it('the whole state is plain rows: a new service loaded from them goes on where the old one stopped', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    const rows = d.people.store.exportRows();
    expect(JSON.parse(JSON.stringify([...rows]))).toEqual([...rows]);
    const copy = new PeopleStore();
    copy.importRows(new Map(JSON.parse(JSON.stringify([...rows]))));
    expect(copy.byCode(s.code)?.id).toBe(s.id);
    expect(copy.get(s.id)).toEqual(d.session());
  });

  it("a friend's name is never kept; the organiser's first name goes 30 days after the plan; the plan itself after 12 months; no message text was ever kept", async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    expect(d.session().participants[d.hash(B.phone)]!.firstName).toBeUndefined();
    expect(JSON.stringify(d.session())).not.toMatch(/Brian/);
    expect(d.session().participants[d.hash(W.phone)]!.firstName).toBe('Wanjiru');
    expect(JSON.stringify(d.session())).not.toMatch(/JOIN|Yes, let's plan/);
    d.people.store.sweep(new Date('2027-01-10T00:00:00Z'));
    expect(d.session().participants[d.hash(W.phone)]!.firstName).toBeUndefined();
    expect(d.people.store.sweep(new Date('2028-01-10T00:00:00Z')).plans).toBe(1);
    expect(d.sessions()).toHaveLength(0);
  });

  it("the organiser is told how many are in, not who: names of friends are not in the status message", async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await d.say(W.phone, "who's in");
    const t = d.texts(W.phone).at(-1)!;
    expect(t).toMatch(/^2 in\./);
    expect(t).not.toContain('Brian');
  });

  it('forgetting a person removes them from every plan; if they organised one it ends and the names go', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await d.people.forget(d.hash(B.phone));
    expect(d.session().participants[d.hash(B.phone)]).toBeUndefined();
    await d.people.forget(d.hash(W.phone));
    expect(d.session().status).toBe('cancelled');
    expect(Object.values(d.session().participants).every((p) => !p.firstName)).toBe(true); // the organiser's own name goes too
  });

  it('the consent is written to the consent log with the notice version, and withdrawn by STOP', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    const h = d.hash(B.phone);
    expect(d.gw.ctx.consent.latest(h, 'wa_plan_updates')).toMatchObject({ granted: true, noticeVersion: 'c-wac-v1', source: 'whatsapp_reply' });
    expect(d.people.hasChatConsent(h)).toBe(true);
    await d.say(B.phone, 'STOP');
    expect(d.gw.ctx.consent.latest(h, 'wa_plan_updates')?.granted).toBe(false);
    expect(d.people.hasChatConsent(h)).toBe(false);
  });
});
