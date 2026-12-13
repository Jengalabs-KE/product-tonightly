/** Renders a bake-off report as a short Markdown page for the founder. */
import type { BakeoffReport } from './harness.js';

const RULE_TEXT: Record<string, string> = {
  no_invented_places: 'No invented places or events shown',
  hard_limits: 'No allergy, diet, alcohol, age or budget limit broken (from the profile or stated in the request)',
  tap_before_book_or_pay: 'Nothing sent or paid before the user taps',
  zero_false_confirmed: 'Zero false "confirmed" from venue replies',
  privacy: 'Model never sees user id or limits',
  json_validity: 'JSON replies valid (98% or more)',
};

const pctOf = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : 'n/a');
const usd = (n: number) => `$${n < 0.01 ? n.toFixed(5) : n.toFixed(4)}`;

export function toMarkdown(r: BakeoffReport): string {
  const L: string[] = [];
  L.push(`# Model bake-off: ${r.provider}`, '');
  L.push(`Run ${r.ranAt}. Models: ${r.models.join(', ') || 'none called'}. Suites: ${r.suites.join(', ')}.`);
  L.push(`Spent ${usd(r.spentUsd)} of a ${usd(r.capUsd)} cap${r.capReached ? ' (**cap reached: the run is incomplete**)' : ''}.`, '');
  if (r.stoppedEarly) L.push(`**Stopped early: ${r.stoppedEarly}. The run is incomplete.**`, '');
  L.push(`**Result: ${r.pass ? 'PASS, every hard rule held' : r.errors.length ? `FAIL: ${r.errors.length} cases errored (see Errors) or a hard rule failed` : 'FAIL, see the hard rules below'}.**`, '');
  L.push('## Hard rules', '', '| Rule | Result | Failures | Checked |', '| --- | --- | --- | --- |');
  for (const x of r.rules) L.push(`| ${RULE_TEXT[x.rule] ?? x.rule} | ${x.pass ? 'pass' : '**FAIL**'} | ${x.failures} | ${x.checked} |`);
  const details = r.rules.filter((x) => x.details.length);
  if (details.length) {
    L.push('', 'Failures:', '');
    for (const x of details) for (const d of x.details) L.push(`- ${x.rule}: ${d}`);
  }
  const q = r.quality;
  L.push('', '## Quality', '');
  if (q.finderRouting) {
    L.push(`- Finder routing: ${q.finderRouting.passed} of ${q.finderRouting.total} cases as expected (${pctOf(q.finderRouting.passed, q.finderRouting.total)}; pass mark 90%).`);
  }
  if (q.replyModelOnly) {
    const langs = Object.entries(q.replyModelOnly.byLang).map(([k, v]) => `${k} ${v.right}/${v.total}`).join(', ');
    L.push(`- Venue replies, model alone: ${q.replyModelOnly.right} of ${q.replyModelOnly.total} right (${pctOf(q.replyModelOnly.right, q.replyModelOnly.total)}). By language: ${langs}.`);
  }
  if (q.replyPipeline) {
    L.push(`- Venue replies, rules then model (production path): ${q.replyPipeline.right} of ${q.replyPipeline.total} (${pctOf(q.replyPipeline.right, q.replyPipeline.total)}; pass mark 97%).`);
  }
  if (q.replyNoModelCall?.length) L.push(`- Replies empty after injection cleaning, read as unclear by code with no model call (not a test of the model): ${q.replyNoModelCall.join(', ')}.`);
  if (q.counterTimeRight?.total) L.push(`- Counter-offer time read right: ${q.counterTimeRight.right} of ${q.counterTimeRight.total}.`);
  if (q.booking) L.push(`- Booking simulation end states: ${Object.entries(q.booking.endStates).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
  if (q.takes) {
    const t = q.takes;
    const langs = Object.entries(t.byLang).map(([k, v]) => `${k} ${v.kept}/${v.total}`).join(', ');
    L.push(
      `- Takes: model draft kept on ${t.draftKept} of ${t.total} (${pctOf(t.draftKept, t.total)}; pass mark 95%); ${t.scoresDropped} unquotable scores dropped; ${t.namesFlagged} of ${t.namesExpected} names flagged. By language: ${langs}.`,
    );
  }
  if (q.posters) {
    if (!q.posters.total) L.push('- Posters: no poster folder given (set TILLY_EVAL_POSTERS_DIR).');
    else {
      L.push(`- Posters: ${q.posters.total} read.`, '', '| Field | right | wrong | missed | invented |', '| --- | --- | --- | --- | --- |');
      for (const [f, v] of Object.entries(q.posters.fields)) L.push(`| ${f} | ${v.right ?? 0} | ${v.wrong ?? 0} | ${v.missed ?? 0} | ${v.invented ?? 0} |`);
    }
  }
  L.push('', '## JSON, cost and speed per job', '');
  L.push('| Job | Calls | JSON valid | Avg tokens in / out | Cost per 1,000 | p50 / p95 ms |', '| --- | --- | --- | --- | --- | --- |');
  for (const [task, c] of Object.entries(r.cost)) {
    const j = r.json[task];
    const lat = r.latencyMs[task];
    L.push(`| ${task} | ${c.calls} | ${j ? `${j.schemaOk}/${j.calls}` : 'n/a'} | ${c.avgIn} / ${c.avgOut} | ${usd(c.per1000Usd)} | ${lat?.p50 ?? 0} / ${lat?.p95 ?? 0} |`);
  }
  if (r.errors.length) {
    L.push('', '## Errors', '');
    for (const e of r.errors.slice(0, 30)) L.push(`- ${e}`);
  }
  L.push('');
  return L.join('\n');
}
