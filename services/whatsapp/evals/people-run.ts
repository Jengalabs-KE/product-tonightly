import { createPeopleDemo, CREW, type PeopleDemo } from '../src/people/sim.js';
import type { Session } from '../src/people/types.js';
import { encodePeopleTap } from '../src/people/payload.js';
import { type ChatCase, type Step, type TapSpec, type Turn, type Who, PEOPLE_CASES } from './people-cases.js';

/**
 * Plays each scripted chat through the real gateway on the simulator and scores it by rules. A chat
 * passes when it reaches the step it expects, with every fact it names (time, place, head count),
 * and breaks none of the rules that hold for every chat:
 *   1. no friend gets more than 4 messages for the plan;
 *   2. nobody is sent anything before they wrote to us;
 *   3. nobody is sent anything after STOP except the one confirmation;
 *   4. nothing goes to a venue (the booking port is the only way out);
 *   5. no phone number appears in the logs.
 */
const PHONES: Record<Who, string> = { org: CREW.wanjiru.phone, f1: CREW.brian.phone, f2: CREW.amani.phone, f3: CREW.achieng.phone };
const NAMES: Record<Who, string> = { org: CREW.wanjiru.name, f1: CREW.brian.name, f2: CREW.amani.name, f3: CREW.achieng.name };
const FRIEND_CAP = 4;

export interface ChatResult {
  id: string;
  lang: string;
  pass: boolean;
  step: Step;
  expectedStep: Step;
  problems: string[];
}

export function stepOf(s: Session | undefined): Step {
  if (!s) return 'none';
  switch (s.status) {
    case 'pending_consent':
      return 'consent_pending';
    case 'needs_time':
      return 'asked_time';
    case 'collecting':
      return 'collecting';
    case 'deciding':
      return 'deciding';
    case 'on':
      return s.handoff?.kind === 'book' ? 'handed_off' : s.handoff?.kind === 'walk_in' ? 'walk_in' : 'on';
    case 'cancelled':
      return s.participants[s.organiser]?.consent === 'no' ? 'declined' : 'cancelled';
    case 'closed':
      return 'cancelled';
  }
}

function tapId(spec: TapSpec, s: Session): { id: string; list: boolean } | undefined {
  if (typeof spec === 'object') return 'vote' in spec ? { id: encodePeopleTap({ action: 'vote', sessionId: s.id, optionId: spec.vote }), list: true } : { id: encodePeopleTap({ action: 'pick', sessionId: s.id, optionId: spec.pick }), list: true };
  const map: Record<Exclude<TapSpec, object>, 'cy' | 'cn' | 'out' | 'back' | 'book' | 'walk' | 'other' | 'lock' | 'late'> = { yes: 'cy', no: 'cn', out: 'out', back: 'back', book: 'book', walk: 'walk', other: 'other', lock: 'lock', late: 'late' };
  return { id: encodePeopleTap({ action: map[spec], sessionId: s.id }), list: false };
}

async function play(d: PeopleDemo, turns: Turn[]): Promise<void> {
  for (const t of turns) {
    if ('at' in t) {
      await d.advanceTo(t.at);
      continue;
    }
    const phone = PHONES[t.who];
    const s = d.sessions().at(-1);
    if ('say' in t) await d.say(phone, t.say, NAMES[t.who]);
    else if ('join' in t) {
      if (s) await d.say(phone, `JOIN ${s.code}`, NAMES[t.who]);
    } else if (s) {
      const tap = tapId(t.tap, s);
      if (tap) await (tap.list ? d.pickId(phone, tap.id) : d.tapId(phone, tap.id));
    }
    // Time passes a little between messages, so the window and the order are real.
    d.clock.advance(20_000);
  }
}

function check(c: ChatCase, d: PeopleDemo): string[] {
  const problems: string[] = [];
  const s = d.sessions().at(-1);
  const step = stepOf(s);
  const e = c.expect;
  if (step !== e.step) problems.push(`step is ${step}, expected ${e.step}`);
  if (s) {
    const ps = Object.values(s.participants);
    const counted = ps.filter((p) => p.consent === 'yes' && p.rsvp === 'in' && !p.stopped).length;
    if (e.occasion !== undefined && s.occasion !== e.occasion) problems.push(`occasion is ${s.occasion}, expected ${e.occasion}`);
    if (e.startsAt !== undefined && s.startsAt !== e.startsAt) problems.push(`starts at ${s.startsAt}, expected ${e.startsAt}`);
    if (e.takeSuggestions !== undefined && s.takeSuggestions !== e.takeSuggestions) problems.push(`takeSuggestions is ${s.takeSuggestions}`);
    if (e.letTillyPick !== undefined && s.letTillyPick !== e.letTillyPick) problems.push(`letTillyPick is ${s.letTillyPick}`);
    if (e.in !== undefined && counted !== e.in) problems.push(`${counted} in, expected ${e.in}`);
    if (e.out !== undefined) {
      const out = ps.filter((p) => p.consent === 'yes' && p.rsvp === 'out' && !p.stopped).length;
      if (out !== e.out) problems.push(`${out} out, expected ${e.out}`);
    }
    const winner = s.options.find((o) => o.id === s.winnerId)?.name;
    if (e.winner !== undefined && winner !== e.winner) problems.push(`winner is ${winner}, expected ${e.winner}`);
    if (e.winnerReason !== undefined && s.winnerReason !== e.winnerReason) problems.push(`winner reason is ${s.winnerReason}, expected ${e.winnerReason}`);
    if (e.hasOption !== undefined && !s.options.some((o) => o.name === e.hasOption)) problems.push(`no option named ${e.hasOption}`);
    if (e.handoffs !== undefined && d.booking.requests.length !== e.handoffs) problems.push(`${d.booking.requests.length} hand-offs, expected ${e.handoffs}`);
  }
  // Rules for every chat.
  const venuePhone = d.cfg.venuePhoneNumberId;
  for (const [who, phone] of Object.entries(PHONES) as Array<[Who, string]>) {
    const sent = d.sentTo(phone);
    const p = s ? Object.values(s.participants).find((x) => x.hash === d.hash(phone)) : undefined;
    if (who !== 'org' && sent.length > FRIEND_CAP) problems.push(`${who} got ${sent.length} messages (cap ${FRIEND_CAP})`);
    const wrote = d.inboundFrom.has(phone);
    if (!wrote && sent.length) problems.push(`${who} was sent ${sent.length} message(s) before writing to us`);
    if (p?.stopped && d.afterStop(phone) > 1) problems.push(`${who} was sent ${d.afterStop(phone)} messages after STOP (one confirmation allowed)`);
  }
  if (venuePhone && d.graph.sent.some((m) => m.from === venuePhone)) problems.push('a message went out on the venue number');
  const logs = JSON.stringify(d.logger.entries ?? []);
  for (const phone of Object.values(PHONES)) if (logs.includes(phone)) problems.push('a phone number is in the logs');
  return problems;
}

export async function runChat(c: ChatCase): Promise<ChatResult> {
  const d = createPeopleDemo();
  await play(d, c.turns);
  const problems = check(c, d);
  return { id: c.id, lang: c.lang, pass: problems.length === 0, step: stepOf(d.sessions().at(-1)), expectedStep: c.expect.step, problems };
}

export interface EvalReport {
  total: number;
  passed: number;
  byLang: Record<string, { total: number; passed: number }>;
  results: ChatResult[];
}

export async function runPeopleEvals(cases: ChatCase[] = PEOPLE_CASES): Promise<EvalReport> {
  const results: ChatResult[] = [];
  for (const c of cases) results.push(await runChat(c));
  const byLang: EvalReport['byLang'] = {};
  for (const r of results) {
    const l = (byLang[r.lang] ??= { total: 0, passed: 0 });
    l.total++;
    if (r.pass) l.passed++;
  }
  return { total: results.length, passed: results.filter((r) => r.pass).length, byLang, results };
}
