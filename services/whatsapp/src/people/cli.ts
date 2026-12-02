import { createPeopleDemo, CREW } from './sim.js';
import { runPeopleEvals } from '../../evals/people-run.js';

/**
 * Plays one made-up Friday on the simulator and prints what each person sees, then the scripted chats.
 *   pnpm exec tsx src/people/cli.ts            (from services/whatsapp)
 * Nothing is sent to Meta: the transport is the fake one.
 */
const d = createPeopleDemo();
const show = (who: string, phone: string, from = 0) => {
  for (const t of d.texts(phone).slice(from)) console.log(`\n  Tilly to ${who}:\n${t.split('\n').map((l) => `    ${l}`).join('\n')}`);
};
const step = (title: string) => console.log(`\n=== ${title}`);

step('Wanjiru starts a plan with one message');
console.log('  Wanjiru: "start our planning session for dinner Friday at 8, take everyone\'s suggestions"');
await d.say(CREW.wanjiru.phone, "start our planning session for dinner Friday at 8, take everyone's suggestions", CREW.wanjiru.name);
const s = d.session();
await d.tap(CREW.wanjiru.phone, { action: 'cy', sessionId: s.id });
show('Wanjiru', CREW.wanjiru.phone);

step('Friends send JOIN, say yes, pick');
for (const f of [CREW.brian, CREW.amani, CREW.achieng]) {
  await d.say(f.phone, `JOIN ${s.code}`, f.name);
  await d.tap(f.phone, { action: 'cy', sessionId: s.id });
}
show('Brian', CREW.brian.phone);
await d.tap(CREW.brian.phone, { action: 'vote', sessionId: s.id, optionId: 'kikos-kitchen' });
await d.say(CREW.amani.phone, 'twende Kilimani Bistro');
await d.tap(CREW.achieng.phone, { action: 'vote', sessionId: s.id, optionId: 'kikos-kitchen' });

step('The cutoff (Friday 12:00): the organiser is asked');
await d.advanceTo('2026-12-04T08:30:00Z'); // an hour and a half before: Wanjiru looks in, so her 24-hour window is open
await d.say(CREW.wanjiru.phone, "who's in", CREW.wanjiru.name);
const mark = d.texts(CREW.wanjiru.phone).length;
await d.advanceTo('2026-12-04T09:00:00Z');
show('Wanjiru', CREW.wanjiru.phone, mark - 1);

step('Wanjiru taps Book: "It\'s on" to everyone in, one hand-off, nothing to a venue');
const mark2 = d.texts(CREW.wanjiru.phone).length;
await d.tap(CREW.wanjiru.phone, { action: 'book', sessionId: s.id });
show('Wanjiru', CREW.wanjiru.phone, mark2);
show('Brian (his window is closed, so the approved template)', CREW.brian.phone, d.texts(CREW.brian.phone).length - 1);
console.log('\n  Hand-off:', JSON.stringify(d.booking.requests.map((r) => ({ place: r.placeName, at: r.slot.toISOString(), people: r.partySize }))));
for (const f of [CREW.brian, CREW.amani, CREW.achieng]) console.log(`  messages to ${f.name}: ${d.sentTo(f.phone).length} (cap 4)`);

const r = await runPeopleEvals();
console.log(`\n=== Scripted chats: ${r.passed} of ${r.total} reach the expected step`, JSON.stringify(r.byLang));
for (const x of r.results.filter((x) => !x.pass)) console.log(`  FAIL ${x.id}: ${x.problems.join('; ')}`);
process.exit(r.passed === r.total ? 0 : 1);
