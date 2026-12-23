import { describe, expect, it } from 'vitest';
import { CREW, CUTOFF, FRI_8PM, LOCK_TIME, count, createPeopleDemo, friendJoins, openPlan, tapAs } from './support.js';

/** An "It's on" message: free text, or the approved template when the 24-hour window was closed. */
const isItsOn = (m: { body: unknown }) => /It's on|"name":"its_on"/.test(JSON.stringify(m.body));
const W = CREW.wanjiru;
const B = CREW.brian;
const A = CREW.amani;
const K = CREW.achieng;

describe('one message starts a plan with that time', () => {
  it("'dinner Friday at 8, take everyone's suggestions' starts a plan for Friday 8pm in Nairobi", async () => {
    const d = createPeopleDemo();
    await d.say(W.phone, "start our planning session for dinner Friday at 8, take everyone's suggestions", W.name);
    const s = d.session();
    expect(s.occasion).toBe('dinner');
    expect(s.startsAt).toBe(FRI_8PM); // 20:00 at UTC+3
    expect(s.takeSuggestions).toBe(true);
    expect(s.organiser).toBe(d.hash(W.phone));
  });

  it("the first reply is Tilly's notice with the C-WAC words and two buttons; nothing else is done before the yes", async () => {
    const d = createPeopleDemo();
    await d.say(W.phone, 'start planning dinner Friday at 8', W.name);
    const [m] = d.texts(W.phone);
    expect(d.texts(W.phone)).toHaveLength(1);
    for (const line of [
      "Hi, I'm Tilly, Plansy's assistant. I'm an AI.",
      'I can plan this with you here and with your friends who join.',
      'To do that, Plansy keeps what you send me in this chat for 30 days, and the plan for 12 months. Anything private you tell me, like a budget, is never shown to the group.',
      "Plansy is for people aged 13 and over. If you're under 18, use it with a parent's or guardian's permission.",
      'OK to go ahead?',
      "[Yes, let's plan] [No, use the link]",
    ])
      expect(m).toContain(line);
    expect(d.session().status).toBe('pending_consent');
    expect(d.session().options).toEqual([]); // no places chosen, nothing prepared before the yes
    expect(d.tilly.memberEvents).toEqual([]);
  });

  it('after the yes the organiser gets the plan and one message to forward with the join link', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    const t = d.texts(W.phone);
    expect(t).toHaveLength(3); // notice, plan, the message to forward
    expect(t[1]).toContain('Dinner, Fri 4 Dec 8pm');
    expect(t[2]).toContain(`JOIN%20${s.code}`);
    expect(t[2]).toContain('wa.me/');
    expect(s.status).toBe('collecting');
    expect(s.options.map((o) => o.name)).toEqual(['Saffron Yard', "Kiko's Kitchen", 'Mercato Verde']);
  });

  it('a time that has gone is not accepted; the organiser is asked again and a later time starts the plan', async () => {
    const d = createPeopleDemo();
    await d.say(W.phone, 'plan dinner today at 9am', W.name);
    await tapAs(d, W.phone, { action: 'cy', sessionId: d.session().id });
    expect(d.session().status).toBe('needs_time');
    expect(d.texts(W.phone).at(-1)).toContain('What day and time?');
    await d.say(W.phone, 'yesterday at 8pm');
    expect(d.session().status).toBe('needs_time');
    await d.say(W.phone, 'tomorrow 8pm');
    expect(d.session().status).toBe('collecting');
    expect(d.session().startsAt).toBe(FRI_8PM);
  });

  it('a message that is not about a plan starts nothing and the gateway answers as before', async () => {
    const d = createPeopleDemo();
    await d.say(W.phone, 'what is the weather in Nairobi on Friday', W.name);
    expect(d.sessions()).toHaveLength(0);
    expect(d.texts(W.phone)).toHaveLength(1);
    expect(d.texts(W.phone)[0]).toContain('I can only help with your Plansy plans');
  });

  it('the free plan allows 4 plans a month: the fifth is answered with one line and starts nothing', async () => {
    const d = createPeopleDemo();
    for (let i = 0; i < 4; i++) await d.say(W.phone, `start planning dinner Friday at 8 number ${i}`, W.name);
    expect(d.sessions()).toHaveLength(4);
    await d.say(W.phone, 'start planning drinks Saturday at 7pm', W.name);
    expect(d.sessions()).toHaveLength(4);
    expect(d.texts(W.phone).at(-1)).toContain('4 plans this month');
  });

  it('the organiser saying no to the notice ends it: nothing else is sent and no plan is kept open', async () => {
    const d = createPeopleDemo();
    await d.say(W.phone, 'start planning dinner Friday at 8', W.name);
    await tapAs(d, W.phone, { action: 'cn', sessionId: d.session().id });
    expect(d.session().status).toBe('cancelled');
    expect(d.session().options).toEqual([]);
    expect(d.texts(W.phone)).toHaveLength(2);
    expect(d.texts(W.phone)[1]).toContain("I won't message you again");
    await d.advanceTo(CUTOFF);
    expect(d.texts(W.phone)).toHaveLength(2);
  });
});

describe('a friend gets nothing before JOIN, and STOP ends all messages at once', () => {
  it('nobody but the organiser is sent anything when the plan opens, closes and locks', async () => {
    const d = createPeopleDemo();
    await openPlan(d);
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    await d.advanceTo('2026-12-04T14:30:00Z'); // the reminder
    const recipients = new Set(d.graph.sent.map((m) => m.to));
    expect([...recipients]).toEqual([W.phone]);
  });

  it('a friend who sent JOIN but has not said yes gets only the notice, never the vote, "It\'s on" or a reminder', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await d.say(B.phone, `JOIN ${s.code}`, B.name);
    expect(d.texts(B.phone)).toHaveLength(1);
    expect(d.texts(B.phone)[0]).toContain('OK to go ahead?');
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    await d.advanceTo('2026-12-04T14:30:00Z');
    expect(d.texts(B.phone)).toHaveLength(1);
    expect(d.session().participants[d.hash(B.phone)]!.consent).toBe('pending');
  });

  it('a friend who says no gets one line and nothing more; they are not counted', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await d.say(B.phone, `JOIN ${s.code}`, B.name);
    await tapAs(d, B.phone, { action: 'cn', sessionId: s.id });
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    expect(d.texts(B.phone)).toHaveLength(2);
    expect(d.texts(B.phone)[1]).toContain("I won't message you again");
    expect(d.people.summary(d.session()).in).toBe(1);
  });

  it('typed words before the yes (not a clear yes) are not read: the plan does not change', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await d.say(B.phone, `JOIN ${s.code}`, B.name);
    for (const t of ['niko ndani', "I'm in and I vote Saffron", 'what about Mama Rocks', 'cancel']) await d.say(B.phone, t);
    const p = d.session().participants[d.hash(B.phone)]!;
    expect(p.consent).toBe('pending');
    expect(p.vote).toBeUndefined();
    expect(d.session().options.map((o) => o.name)).not.toContain('Mama Rocks');
    expect(d.texts(B.phone)).toHaveLength(1);
  });

  it('STOP in the middle of a plan: one confirmation, then nothing at the cutoff, the lock or the reminder', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await friendJoins(d, A.phone, A.name, s.code, s.id);
    const before = count(d, B.phone);
    await d.say(B.phone, 'STOP');
    expect(count(d, B.phone)).toBe(before + 1);
    expect(d.texts(B.phone).at(-1)).toContain("You won't get any more messages"); // the gateway's one confirmation
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    await d.advanceTo('2026-12-04T14:30:00Z');
    expect(count(d, B.phone)).toBe(before + 1);
    expect(count(d, A.phone)).toBeGreaterThan(before); // the others still get "It's on"
    expect(d.people.summary(d.session()).in).toBe(2);
    expect(d.session().participants[d.hash(B.phone)]!.stopped).toBe(true);
  });

  it('STOP ends the messages of every plan the person is in, not only one', async () => {
    const d = createPeopleDemo();
    const p1 = await openPlan(d);
    await d.say(A.phone, 'start planning drinks Saturday at 7pm', A.name);
    const p2 = d.sessions().at(-1)!;
    await tapAs(d, A.phone, { action: 'cy', sessionId: p2.id });
    await friendJoins(d, B.phone, B.name, p1.code, p1.id);
    await d.say(B.phone, `JOIN ${p2.code}`, B.name);
    const before = count(d, B.phone);
    await d.say(B.phone, 'stop');
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    await d.advanceTo('2026-12-05T09:30:00Z');
    expect(count(d, B.phone)).toBe(before + 1);
    expect(d.sessions().every((s) => s.participants[d.hash(B.phone)]?.stopped)).toBe(true);
  });

  it('a STOP phrase in Sheng or Swahili works the same', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await friendJoins(d, A.phone, A.name, s.code, s.id);
    await d.say(B.phone, 'acha kunitumia messages');
    await d.say(A.phone, 'msinitumie');
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    expect(d.people.summary(d.session()).in).toBe(1);
    for (const p of [B, A]) expect(d.sentTo(p.phone).map((m) => JSON.stringify(m.body)).join('')).not.toMatch(/It's on/);
  });

  it('after STOP a JOIN gets no answer; after START and a new JOIN the notice is asked again', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await d.say(B.phone, 'STOP');
    const n = count(d, B.phone);
    await d.say(B.phone, `JOIN ${s.code}`, B.name);
    expect(count(d, B.phone)).toBe(n);
    await d.say(B.phone, 'START');
    const m = count(d, B.phone);
    await d.say(B.phone, `JOIN ${s.code}`, B.name);
    expect(count(d, B.phone)).toBe(m + 1); // the notice (m already counts START's reply)
    expect(d.texts(B.phone).at(-1)).toContain('OK to go ahead?');
    expect(d.session().participants[d.hash(B.phone)]!.consent).toBe('pending');
  });

  it('the organiser sending STOP ends the plan; friends who were in are told once; nothing else is sent to the organiser', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    const w = count(d, W.phone);
    await d.say(W.phone, 'STOP');
    expect(count(d, W.phone)).toBe(w + 1);
    expect(d.session().status).toBe('cancelled');
    expect(d.texts(B.phone).at(-1)).toContain('called off');
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    expect(count(d, W.phone)).toBe(w + 1);
    expect(d.texts(B.phone).filter((t) => t.includes('called off'))).toHaveLength(1);
  });

  it('a person who sent STOP is not counted and cannot be messaged by a later organiser command', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await d.say(B.phone, 'STOP');
    const n = count(d, B.phone);
    await d.say(W.phone, 'cancel');
    await d.people.organiserCommand(s.id, d.hash(W.phone), { kind: 'cancel' });
    expect(count(d, B.phone)).toBe(n);
  });
});

describe('no friend gets more than 4 messages for one plan', () => {
  async function busyFriend(d: ReturnType<typeof createPeopleDemo>, phone: string, name: string, s: { id: string; code: string }) {
    await d.say(phone, `JOIN ${s.code}`, name);
    for (let i = 0; i < 5; i++) await d.say(phone, `JOIN ${s.code}`, name);
    await tapAs(d, phone, { action: 'cy', sessionId: s.id });
    for (let i = 0; i < 6; i++) await tapAs(d, phone, { action: 'vote', sessionId: s.id, optionId: ['saffron-yard', 'kikos-kitchen', 'mercato-verde'][i % 3]! });
    for (let i = 0; i < 4; i++) {
      await tapAs(d, phone, { action: 'out', sessionId: s.id });
      await tapAs(d, phone, { action: 'back', sessionId: s.id });
    }
    for (const t of ['hello', 'hey', 'what?', 'lol', "who's coming?", "who's in", 'how many', 'ok', 'thanks', 'asante', '3', 'ideas?']) await d.say(phone, t);
    await d.say(phone, 'what about Kibanda Kings');
    await d.say(phone, 'twende Mama Rocks');
  }

  it('a friend who taps and types everything gets at most 4, and "It\'s on" and the reminder are among them', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d, "start planning dinner Friday at 8, take everyone's suggestions");
    await busyFriend(d, B.phone, B.name, s);
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    await d.advanceTo('2026-12-04T14:30:00Z');
    expect(count(d, B.phone)).toBeLessThanOrEqual(4);
    const p = d.session().participants[d.hash(B.phone)]!;
    expect(p.sent).toBe(count(d, B.phone));
    expect(p.sentKinds).toContain('its_on');
    expect(p.sentKinds).toContain('reminder');
    expect(p.sentKinds.slice(0, 2)).toEqual(['consent', 'welcome']);
  });

  it('the cap holds for every friend of a plan with many people and a lot of noise', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d, "start planning dinner Friday at 8, take everyone's suggestions");
    for (const f of [B, A, K, CREW.kevin, CREW.otieno]) await busyFriend(d, f.phone, f.name, s);
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    await d.advanceTo('2026-12-04T14:30:00Z');
    for (const f of [B, A, K, CREW.kevin, CREW.otieno]) expect(count(d, f.phone)).toBeLessThanOrEqual(4);
  });

  it('a friend who already said yes to the notice (second plan) gets welcome, vote, "It\'s on", reminder: 4', async () => {
    const d = createPeopleDemo();
    const first = await openPlan(d);
    await friendJoins(d, B.phone, B.name, first.code, first.id);
    await d.say(A.phone, 'start planning drinks Saturday at 7pm', A.name);
    const second = d.sessions().at(-1)!;
    await tapAs(d, A.phone, { action: 'cy', sessionId: second.id });
    await d.say(B.phone, `JOIN ${second.code}`, B.name); // no notice again
    const p = d.sessions().find((x) => x.id === second.id)!.participants[d.hash(B.phone)]!;
    expect(p.consent).toBe('yes');
    expect(p.sentKinds[0]).toBe('welcome');
    for (let i = 0; i < 8; i++) await d.say(B.phone, 'hello');
    await d.advanceTo('2026-12-05T08:00:00Z');
    await d.advanceTo('2026-12-05T08:30:00Z');
    await d.advanceTo('2026-12-05T11:30:00Z');
    const sent = d.sessions().find((x) => x.id === second.id)!.participants[d.hash(B.phone)]!.sent;
    expect(sent).toBeLessThanOrEqual(4);
  });

  it('the cap is per plan: the same friend in a second plan has a new 4', async () => {
    const d = createPeopleDemo();
    const first = await openPlan(d);
    await friendJoins(d, B.phone, B.name, first.code, first.id);
    await d.say(A.phone, 'start planning drinks Saturday at 7pm', A.name);
    const second = d.sessions().at(-1)!;
    await tapAs(d, A.phone, { action: 'cy', sessionId: second.id });
    await d.say(B.phone, `JOIN ${second.code}`, B.name);
    expect(d.sessions().find((x) => x.id === second.id)!.participants[d.hash(B.phone)]!.sent).toBe(1);
  });

  it('the cap cannot be got round by a retried webhook: the same message id is handled once', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    const raw = d.inbound.text(B.phone, `JOIN ${s.code}`, d.clock.now(), B.name);
    await d.deliver(raw);
    await d.deliver(raw);
    await d.deliver(raw);
    expect(count(d, B.phone)).toBe(1);
  });

  it('the one confirmation after STOP is outside the cap and is the only thing sent after it', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    await d.advanceTo('2026-12-04T14:30:00Z');
    const p = d.session().participants[d.hash(B.phone)]!;
    expect(p.sent).toBe(4);
    await d.say(B.phone, 'STOP');
    expect(count(d, B.phone)).toBe(5); // 4 plan messages + the STOP confirmation, which the gateway sends
    expect(d.session().participants[d.hash(B.phone)]!.sent).toBe(4);
  });
});

describe("the cutoff picks by the huddle rules and 'It's on' goes to everyone in", () => {
  it('most picks wins; "It\'s on" goes once to each person who is in and to nobody else', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await friendJoins(d, A.phone, A.name, s.code, s.id);
    await friendJoins(d, K.phone, K.name, s.code, s.id);
    await d.say(CREW.kevin.phone, `JOIN ${s.code}`, CREW.kevin.name); // asked, never answered
    await tapAs(d, K.phone, { action: 'out', sessionId: s.id }); // Achieng is out
    await tapAs(d, B.phone, { action: 'vote', sessionId: s.id, optionId: 'kikos-kitchen' });
    await tapAs(d, A.phone, { action: 'vote', sessionId: s.id, optionId: 'kikos-kitchen' });
    await tapAs(d, W.phone, { action: 'vote', sessionId: s.id, optionId: 'mercato-verde' });
    await d.advanceTo(CUTOFF);
    expect(d.session().status).toBe('deciding');
    expect(d.session().winnerId).toBe('kikos-kitchen');
    expect(d.session().winnerReason).toBe('most_picks');
    const toldBefore = new Map([B, A, K, CREW.kevin].map((f) => [f.phone, count(d, f.phone)]));
    await d.advanceTo(LOCK_TIME);
    expect(d.session().status).toBe('on');
    const itsOn = (phone: string) => d.sentTo(phone).filter(isItsOn).length;
    for (const f of [B, A, W]) expect(itsOn(f.phone)).toBe(1);
    expect(itsOn(K.phone)).toBe(0); // out
    expect(itsOn(CREW.kevin.phone)).toBe(0); // never said yes
    expect(count(d, K.phone)).toBe(toldBefore.get(K.phone));
    expect(count(d, CREW.kevin.phone)).toBe(toldBefore.get(CREW.kevin.phone));
    await d.advanceTo('2026-12-04T09:40:00Z');
    for (const f of [B, A, W]) expect(itsOn(f.phone)).toBe(1); // not again
  });

  it('the text says the place, the day and time and how many are going', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await tapAs(d, B.phone, { action: 'vote', sessionId: s.id, optionId: 'mercato-verde' });
    await d.advanceTo(CUTOFF);
    await d.advanceTo(LOCK_TIME);
    const text = d.texts(B.phone).at(-1)!;
    expect(text).toMatch(/Mercato Verde/);
    expect(text).toMatch(/Fri 4 Dec/);
    expect(text).toMatch(/8pm/);
  });

  it('a person whose 24-hour window is closed gets the approved "its_on" template, not a free message', async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await d.advanceTo(CUTOFF); // 27 hours after Brian last wrote
    await d.advanceTo(LOCK_TIME);
    const last = d.sentTo(B.phone).at(-1)!.body as { type: string; template?: { name: string } };
    expect(last.type).toBe('template');
    expect(last.template?.name).toBe('its_on');
  });

  it("the organiser is asked Book / Pick another / We'll walk in with the reason, and the lock follows 15 minutes later if they do not answer", async () => {
    const d = createPeopleDemo();
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await tapAs(d, W.phone, { action: 'vote', sessionId: s.id, optionId: 'saffron-yard' });
    await tapAs(d, B.phone, { action: 'vote', sessionId: s.id, optionId: 'mercato-verde' });
    await d.advanceTo('2026-12-04T08:00:00Z');
    await d.say(W.phone, "who's in"); // the organiser is in the chat this morning, so the window is open
    await d.advanceTo(CUTOFF);
    const ask = d.texts(W.phone).at(-1)!;
    expect(ask).toContain('Saffron Yard');
    expect(ask).toContain('your pick broke it');
    expect(ask).toContain('[Book] [Pick another] [We\'ll walk in]');
    expect(d.session().status).toBe('deciding');
    await d.advanceTo('2026-12-04T09:14:00Z');
    expect(d.session().status).toBe('deciding');
    await d.advanceTo('2026-12-04T09:16:00Z');
    expect(d.session().status).toBe('on');
    expect(d.session().lockedBy).toBe('time');
  });
});

describe('Book hands the plan to the booking flow and sends nothing to a venue', () => {
  async function plan() {
    const d = createPeopleDemo({ cfg: { venuePhoneNumberId: 'venue-number-1' } });
    // An opted-in venue exists: if anything wrote to venues, it could.
    d.gw.registerVenueOptIn({ venueId: 'venue_saffron', name: 'Saffron Yard', phone: '15550100900', method: 'phone_call', recordedBy: 'ops-test', evidenceRef: 'call-1' });
    const s = await openPlan(d);
    await friendJoins(d, B.phone, B.name, s.code, s.id);
    await friendJoins(d, A.phone, A.name, s.code, s.id);
    await d.advanceTo(CUTOFF);
    return { d, s };
  }

  it('the Book tap makes one hand-off with the place, the time and the head count', async () => {
    const { d, s } = await plan();
    await tapAs(d, W.phone, { action: 'book', sessionId: s.id });
    expect(d.booking.requests).toHaveLength(1);
    const r = d.booking.requests[0]!;
    expect(r.placeName).toBe('Saffron Yard');
    expect(r.slot.toISOString()).toBe(FRI_8PM);
    expect(r.partySize).toBe(3);
    expect(r.organiserRef).toBe(d.ref(W.phone));
    expect(d.session().handoff?.kind).toBe('book');
    expect(d.session().status).toBe('on');
  });

  it('nothing is sent to a venue: no message on the venue number, none to the venue, no booking thread opened', async () => {
    const { d, s } = await plan();
    const venueNumber = d.cfg.venuePhoneNumberId!;
    await tapAs(d, W.phone, { action: 'book', sessionId: s.id });
    await d.advanceTo(LOCK_TIME);
    await d.advanceTo('2026-12-04T14:30:00Z');
    expect(d.graph.sent.filter((m) => m.from === venueNumber || m.to === '15550100900')).toEqual([]);
    expect(d.gw.ctx.bookings.all().length).toBe(0);
    expect(d.tilly.bookingEvents).toEqual([]);
  });

  it('a second Book changes nothing: still one hand-off, and the organiser is not told twice', async () => {
    const { d, s } = await plan();
    await tapAs(d, W.phone, { action: 'book', sessionId: s.id });
    const n = count(d, W.phone);
    await tapAs(d, W.phone, { action: 'book', sessionId: s.id });
    await d.say(W.phone, 'book it');
    expect(d.booking.requests).toHaveLength(1);
    expect(count(d, W.phone)).toBe(n);
  });

  it('only the organiser can Book: a friend tapping the organiser\'s button, or a plan they are not in, changes nothing', async () => {
    const { d, s } = await plan();
    await tapAs(d, B.phone, { action: 'book', sessionId: s.id });
    await tapAs(d, K.phone, { action: 'book', sessionId: s.id }); // not in the plan at all
    await tapAs(d, A.phone, { action: 'walk', sessionId: s.id });
    expect(d.booking.requests).toHaveLength(0);
    expect(d.session().status).toBe('deciding');
    expect(d.session().handoff).toBeUndefined();
  });

  it('typed "book" before the vote closes is not a hand-off; the organiser is told when it can happen', async () => {
    const d = createPeopleDemo();
    await openPlan(d);
    await d.say(W.phone, 'book it');
    expect(d.booking.requests).toHaveLength(0);
    expect(d.texts(W.phone).at(-1)).toContain('once the vote closes');
  });

  it("We'll walk in locks it with no hand-off at all", async () => {
    const { d, s } = await plan();
    await tapAs(d, W.phone, { action: 'walk', sessionId: s.id });
    expect(d.booking.requests).toHaveLength(0);
    expect(d.session().handoff?.kind).toBe('walk_in');
    expect(d.session().status).toBe('on');
    const itsOn = d.sentTo(B.phone).filter(isItsOn).length;
    expect(itsOn).toBe(1);
  });

  it('when booking is down the organiser is told, nothing is recorded as handed over, and a second try works', async () => {
    const { d, s } = await plan();
    d.booking.failNext = true;
    await tapAs(d, W.phone, { action: 'book', sessionId: s.id });
    expect(d.texts(W.phone).at(-1)).toContain("couldn't hand");
    expect(d.session().handoff).toBeUndefined();
    await d.say(W.phone, 'book');
    expect(d.booking.requests).toHaveLength(1);
    expect(d.session().handoff?.kind).toBe('book');
  });

  it('Book after the automatic lock still works once', async () => {
    const { d, s } = await plan();
    await d.say(W.phone, "who's in"); // the organiser writes, so their window is open again
    await d.advanceTo(LOCK_TIME);
    expect(d.session().status).toBe('on');
    expect(d.texts(W.phone).at(-1)).toContain('Book a table?');
    await tapAs(d, W.phone, { action: 'book', sessionId: s.id });
    expect(d.booking.requests).toHaveLength(1);
  });

  it('the people flow is given no way to reach a venue: the code takes the booking port, not a sender or a venue number', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const dir = new URL('../../src/people/', import.meta.url);
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts') && x !== 'sim.ts')) {
      const src = readFileSync(new URL(f, dir), 'utf8');
      expect(src, f).not.toMatch(/venuePhoneNumberId|line:\s*'venue'|requestBooking|BookingStore|handleVenue/);
    }
  });
});
