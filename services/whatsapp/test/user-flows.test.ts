/* eslint-disable @typescript-eslint/no-explicit-any -- loosely typed mocks and fixtures */
import { beforeEach, describe, expect, it } from 'vitest';
import { createDemo, type Demo, lastText, PEOPLE, PLAN } from '../src/sim/demo.js';

let d: Demo;
const A = PEOPLE.amani.phone;
const B = PEOPLE.brian.phone;

beforeEach(() => {
  d = createDemo();
});

const join = (phone: string, name = 'Amani Demo') => d.say(phone, `JOIN ${PLAN.code}`, name);

describe('join a plan from a link', () => {
  it('JOIN with the code adds the person, records consent and says how to stop', async () => {
    const r = await join(A);
    expect(r).toMatchObject({ status: 200, handled: 1 });
    expect(await d.huddle.isMember(PLAN.planId, d.ref(A))).toBe(true);
    expect(d.gw.ctx.consent.latest(d.hash(A), 'wa_plan_updates')).toMatchObject({ granted: true, noticeVersion: 'wa-join-v1', source: 'whatsapp_reply' });
    const text = lastText(d, A);
    expect(text).toContain("Hi Amani, you're in the Dinner plan, Fri 4 Dec, 7:30pm–10pm");
    expect(text).toContain('Reply STOP');
    expect(text).toContain('[Vote now]');
    expect(d.tilly.memberEvents.at(-1)).toMatchObject({ type: 'joined', memberRef: d.ref(A) });
  });
  it('a pasted plan link works too', async () => {
    await d.say(A, `https://plansy.example/p/${PLAN.code}`);
    expect(await d.huddle.isMember(PLAN.planId, d.ref(A))).toBe(true);
  });
  it('joining twice says you are already in', async () => {
    await join(A);
    await join(A);
    expect(lastText(d, A)).toContain("You're already in");
  });
  it('an unknown code gets a clear answer and no join', async () => {
    await d.say(A, 'JOIN ZZZZZZ');
    expect(lastText(d, A)).toContain("didn't work");
  });
  it('a closed plan refuses joins', async () => {
    d.huddle.setStatus(PLAN.planId, 'locked');
    await join(A);
    expect(lastText(d, A)).toContain('has ended');
  });
  it('the member ref given to the Huddle engine holds no phone number', async () => {
    await join(A);
    expect(d.ref(A)).toMatch(/^wa:ph_[0-9a-f]{32}$/);
    expect(d.ref(A)).not.toContain(A);
  });
});

describe('vote with list and buttons', () => {
  beforeEach(async () => {
    await join(A);
  });
  it('Vote now shows a list of spots with my vote state', async () => {
    await d.tap(A, 'v1:votemenu:plan_demo', 'Vote now');
    const m = d.graph.last(A)!.body as any;
    expect(m.interactive.type).toBe('list');
    expect(m.interactive.action.sections[0].rows.map((r: any) => r.title)).toEqual(['Saffron Yard', 'Mercato Verde', "Kiko's Kitchen"]);
    expect(m.interactive.action.sections[0].rows[0].description).toBe('Westlands · KSh 1,800 · Not voted yet');
  });
  it('picking a spot offers In / Maybe / Pass, and a tap records the vote', async () => {
    await d.pick(A, 'v1:pick:plan_demo:pitch_a', 'Saffron Yard');
    const m = d.graph.last(A)!.body as any;
    expect(m.interactive.action.buttons.map((b: any) => b.reply.title)).toEqual(['In', 'Maybe', 'Pass']);
    await d.tap(A, 'v1:vote:plan_demo:pitch_a:in', 'In');
    expect(await d.huddle.memberVotes(PLAN.planId, d.ref(A))).toEqual({ pitch_a: 'in' });
    expect(lastText(d, A)).toContain("Got it: you're in on Saffron Yard. So far: 1 in, 0 maybe, 0 pass.");
  });
  it('totals only: the reply never names who voted what', async () => {
    await join(B, 'Brian Demo');
    await d.tap(B, 'v1:vote:plan_demo:pitch_a:pass', 'Pass');
    await d.tap(A, 'v1:vote:plan_demo:pitch_a:in', 'In');
    expect(lastText(d, A)).toContain('1 in, 0 maybe, 1 pass');
    expect(lastText(d, A)).not.toMatch(/Brian/);
  });
  it('typing "vote" opens the menu for the current plan', async () => {
    await d.say(A, 'vote');
    expect((d.graph.last(A)!.body as any).interactive.type).toBe('list');
  });
  it('someone not in the plan cannot vote by replaying a button id', async () => {
    await d.tap(B, 'v1:vote:plan_demo:pitch_a:in', 'In');
    expect(await d.huddle.memberVotes(PLAN.planId, d.ref(B))).toEqual({});
    expect(lastText(d, B)).toContain("You're not in that plan");
  });
  it('after the lock, votes are refused and the winner is shown', async () => {
    d.huddle.lock(PLAN.planId);
    await d.tap(A, 'v1:vote:plan_demo:pitch_b:in', 'In');
    expect(lastText(d, A)).toContain("Voting has closed. It's on at");
  });
  it.each(['cancelled', 'postponed'] as const)('after the lock on an event that was %s, no old button is answered "It\'s on"', async (how) => {
    d.huddle.lock(PLAN.planId);
    const getPlan = d.huddle.getPlan.bind(d.huddle);
    d.huddle.getPlan = async (id) => {
      const p = await getPlan(id);
      if (!p) return p;
      const rest = { ...p };
      delete rest.winner;
      return { ...rest, calledOff: { name: 'Made-up Gig', how } };
    };
    for (const button of ['v1:votemenu:plan_demo', 'v1:pick:plan_demo:pitch_a', 'v1:vote:plan_demo:pitch_a:in']) {
      await d.tap(A, button, 'Tap');
      expect(lastText(d, A), button).toBe(`Voting has closed, but Made-up Gig was ${how}. Check with the organiser.`);
    }
  });
});

describe("can't make it, back in, running late", () => {
  beforeEach(async () => {
    await join(A);
  });
  it("the template button marks the person out and tells Tilly", async () => {
    await d.tapTemplate(A, 'v1:out:plan_demo', "Can't make it");
    expect(lastText(d, A)).toContain("you're out of the Dinner plan");
    expect(d.tilly.memberEvents.at(-1)).toMatchObject({ type: 'cant_make_it', planId: PLAN.planId });
    expect(d.gw.ctx.threads.isOut(PLAN.planId, d.hash(A))).toBe(true);
    await d.tap(A, 'v1:back:plan_demo', "I'm back in");
    expect(lastText(d, A)).toContain("You're in the Dinner plan again");
    expect(d.gw.ctx.threads.isOut(PLAN.planId, d.hash(A))).toBe(false);
  });
  it('typing it works too', async () => {
    await d.say(A, "can't make it, sorry!");
    expect(d.tilly.memberEvents.at(-1)).toMatchObject({ type: 'cant_make_it' });
  });
  it('running late tells Tilly', async () => {
    await d.say(A, 'running late, stuck in traffic');
    expect(d.tilly.memberEvents.at(-1)).toMatchObject({ type: 'running_late' });
    expect(lastText(d, A)).toContain("you're running late");
  });
});

describe('STOP and START', () => {
  beforeEach(async () => {
    await join(A);
  });
  it('STOP is honoured at once: one confirmation, then nothing', async () => {
    await d.say(A, 'STOP');
    expect(lastText(d, A)).toContain("You won't get any more messages");
    expect(d.gw.ctx.optOut.has(d.hash(A))).toBe(true);
    expect(d.gw.ctx.consent.has(d.hash(A), 'wa_plan_updates')).toBe(false);
    const before = d.graph.to(A).length;
    await d.say(A, 'vote');
    d.huddle.lock(PLAN.planId);
    const r = await d.gw.notifyItsOn(PLAN.planId, PLAN.slot);
    expect(r[0]!.result).toMatchObject({ ok: false, reason: 'opted_out' });
    expect(d.graph.to(A).length).toBe(before);
    expect(d.tilly.memberEvents.some((e) => e.type === 'opted_out')).toBe(true);
  });
  it('START turns plan updates back on', async () => {
    await d.say(A, 'stop');
    await d.say(A, 'START');
    expect(d.gw.ctx.optOut.has(d.hash(A))).toBe(false);
    expect(d.gw.ctx.consent.has(d.hash(A), 'wa_plan_updates')).toBe(true);
    expect(lastText(d, A)).toContain('Plan updates are on again');
  });
});

describe('scope guard replies', () => {
  it('off-topic gets a pointer to the app and nothing else', async () => {
    await d.say(A, 'who won the match last night?');
    expect(lastText(d, A)).toBe('I can only help with your Plansy plans here: votes, bookings, reminders and posters. For anything else, open the app: https://plansy.example/app Reply STOP to stop messages.');
    expect(d.graph.to(A)).toHaveLength(1);
  });
  it('a going-out request points to Tilly in the app, with no answer on WhatsApp', async () => {
    await d.say(A, 'any rooftop bars in Westlands tonight?');
    expect(lastText(d, A)).toBe('Tilly can find that for you in the app: https://plansy.example/app/ask');
  });
  it('the off-topic text is not logged', async () => {
    await d.say(A, 'write my CV for a banking job');
    expect(JSON.stringify(d.logger.entries)).not.toContain('banking');
  });
  it('stickers and voice notes get a short explanation', async () => {
    await d.deliver(d.inbound.image(A, '1', d.clock.now(), { mimeType: 'image/gif' }));
    expect(lastText(d, A)).toContain('photo');
  });
});

describe('are you 18 or older', () => {
  const bar = () =>
    d.huddle.addPlan({ planId: 'plan_bar', code: 'BARBAR', occasion: 'drinks', organiserFirstName: 'Wanjiru', organiserRef: d.ref(PEOPLE.wanjiru.phone), windowStart: PLAN.windowStart, windowEnd: PLAN.windowEnd, deadline: PLAN.deadline, maxMembers: 40, pitches: [{ pitchId: 'pitch_bar', placeName: 'Made-up Bar', adultsOnly: true }] });
  const said = () => d.huddle.declared18Plus.get(d.ref(A));
  beforeEach(async () => {
    bar();
    await d.say(A, 'JOIN BARBAR', 'Amani Demo');
  });

  it('asks on joining, and in place of the vote until a button is tapped', async () => {
    const ask = lastText(d, A);
    expect(ask).toContain('are you 18 or older?');
    expect(ask).toContain("[I'm 18 or older] [No, I'm under 18] [Not now]");
    await d.say(A, 'vote');
    expect(lastText(d, A)).toBe(ask);
    await d.tap(A, 'v1:pick:plan_bar:pitch_bar');
    expect(lastText(d, A)).toBe(ask);
    expect(said()).toBeUndefined();
  });
  it.each([['yes', true], ['no', false], ['later', undefined]] as const)('%s saves %s, opens the vote and is not asked again', async (answer, saved) => {
    await d.tap(A, `v1:age:plan_bar:${answer}`);
    expect(said()).toBe(saved);
    expect((d.graph.last(A)!.body as any).interactive.type).toBe('list');
    await d.say(A, 'vote');
    expect((d.graph.last(A)!.body as any).interactive.type).toBe('list');
  });
  it('a no on one plan is asked again on another', async () => {
    await d.tap(A, 'v1:age:plan_bar:no');
    await join(A);
    expect(lastText(d, A)).toContain("you're in the Dinner plan");
    await d.tap(A, 'v1:votemenu:plan_bar');
    expect(lastText(d, A)).toContain('are you 18 or older?');
  });
  it('after the vote closed nobody is asked, and a late answer is still saved', async () => {
    d.huddle.setStatus('plan_bar', 'locked');
    await d.say(A, 'vote');
    expect(lastText(d, A)).not.toContain('are you 18');
    await d.tap(A, 'v1:age:plan_bar:yes');
    expect(said()).toBe(true);
    expect(lastText(d, A)).toContain("that's saved");
  });
  it('a changed or unknown answer id is not an answer', async () => {
    await d.tap(A, 'v1:age:plan_bar:maybe');
    expect(said()).toBeUndefined();
  });
});
