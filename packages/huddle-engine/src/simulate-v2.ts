/**
 * The decision-rule simulation for engine v2 (F21, plan/19 3b.3): many made-up groups of 1 to 12 people, run
 * through today's rules, each result checked against the hard limits. Same seed, same report.
 *
 * It lives outside `src/v2` because it makes up clock times for its groups, and `src/v2` holds no
 * time values outside the K-table. Every group is made up: ids such as "p3", names such as "Friend 3", places "Place A" to "Place F".
 *
 * What a run varies: the group size (1 to 12, every size equally often), light and named guests,
 * people who dropped out, late joiners (who join after others voted), Simple mode or the open vote,
 * 1 to 6 options (2 or 3 in Simple mode) with some breaking a profile limit, fit scores with ties,
 * how many people answered (nobody, some, everyone), votes and picks, Can'ts, rejects for Simply
 * decide, and whether the cutoff has passed.
 *
 * The hard limits a run must never break:
 *   H1  the winner never breaks a profile limit;
 *   H2  the winner is one of the options and was not removed by a Can't or turned down;
 *   H3  a decided result has a reason line and names its winner; a runner-up whenever another place could win;
 *   H4  every result has a next action, and "offer new options" only when nothing can win;
 *   H5  Simple mode: the winner has at least as many picks as any other option;
 *   H6  the open vote: the winner has at least as many In as any other place still in, unless the guard stopped it;
 *   H7  no count is higher than the number of people who can vote (named guests and people out never count);
 *   H8  the vote is "ready" only when everyone who is in voted or the time ended;
 *   H9  a late joiner who is in counts like anyone else; someone who dropped out does not.
 */

import { seededRandom } from "./util.js";
import { voters } from "./v2/decide.js";
import { voteResult, simplyDecide, type Reject } from "./v2/flow.js";
import type { PlanInput } from "./v2/plan.js";
import { everyoneVoted } from "./v2/plan.js";
import type { Cant, Decision, Option, Person, Plan, Vote, VoteValue } from "./v2/types.js";

const MIN = 60_000;
const HOUR = 60 * MIN;

export interface SimOptions {
  seed: string;
  runs: number;
  /** Group sizes to cycle through. Default 1 to 12. */
  sizes?: number[];
}

export interface SimProblem {
  run: number;
  size: number;
  mode: Plan["mode"];
  limit: string;
  detail: string;
}

export interface SimReport {
  seed: string;
  runs: number;
  /** Runs per group size. */
  bySize: Record<number, number>;
  /** Runs per mode. */
  byMode: Record<string, number>;
  /** How results were decided (the `why` code), over the vote and Simply decide. */
  byWhy: Record<string, number>;
  /** Result status, over the vote and Simply decide. */
  byStatus: Record<string, number>;
  /** The next action each result gave. */
  byNext: Record<string, number>;
  /** Runs where Simply decide brought up a second best. */
  secondBest: number;
  /** Runs with guests, late joiners, nobody answering, and a tie on the top count. */
  cases: { guests: number; lateJoiners: number; noVotes: number; ties: number; limits: number };
  problems: SimProblem[];
}

const LETTERS = "ABCDEF";

function bump(m: Record<string | number, number>, k: string | number) {
  m[k] = (m[k] ?? 0) + 1;
}

/** One made-up group and its plan. */
export interface SimGroup {
  input: PlanInput;
  rejects: Reject[];
  lateJoiners: number;
  guests: number;
}

/** Builds the made-up group of run `run`. Exported so a test can look at one. */
export function makeGroup(seed: string, run: number, size: number): SimGroup {
  const rnd = seededRandom(`${seed}:${run}`);
  const chance = (p: number) => rnd() < p;
  const pickOf = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;

  const mode: Plan["mode"] = chance(0.5) ? "simple" : "open";
  const created = Date.UTC(2026, 11, 10, 9, 0);
  const table = created + 11 * HOUR;
  const plan: Plan = {
    id: `sim-${run}`,
    mode,
    shape: "pick_place",
    state: "open",
    organiserId: "p0",
    createdAt: created,
    sharedAt: created + 5 * MIN,
    tableTime: table,
    utcOffsetMin: 180,
  };

  // People: the organiser first, then friends; some guests, some late, some out.
  const people: Person[] = [];
  let guests = 0;
  let lateJoiners = 0;
  for (let i = 0; i < size; i++) {
    let kind: Person["kind"] = "member";
    if (i > 0 && size >= 3 && chance(0.25)) {
      kind = chance(0.5) ? "light_guest" : "named_guest";
      guests++;
    }
    const late = i > 0 && chance(0.15);
    if (late) lateJoiners++;
    people.push({
      id: `p${i}`,
      kind,
      name: i === 0 ? "Organiser" : `Friend ${i}`,
      in: i === 0 || !chance(0.1),
      reachable: kind !== "named_guest",
      joinedAt: late ? created + 6 * HOUR : created + i * MIN,
    });
  }

  // Options: 2 or 3 in Simple mode, 1 to 6 in the open vote. Fit scores on a coarse grid, so ties happen.
  const n = mode === "simple" ? 2 + Math.floor(rnd() * 2) : 1 + Math.floor(rnd() * 6);
  const options: Option[] = [];
  for (let i = 0; i < n; i++) {
    const o: Option = { placeId: LETTERS[i]!.toLowerCase(), name: `Place ${LETTERS[i]}`, fit: Math.round(rnd() * 4) / 4 };
    if (chance(0.12)) o.breaksLimit = true;
    if (chance(0.5)) {
      o.travelMinutes = {};
      for (const p of people) if (chance(0.6)) o.travelMinutes[p.id] = 5 + Math.floor(rnd() * 8) * 5;
    }
    options.push(o);
  }
  for (const p of people) if (chance(0.3)) p.hasStartArea = true;

  // Answers: nobody, some or everyone; late joiners answer last.
  const turnout = pickOf([0, 0.5, 1, 1]);
  const votes: Vote[] = [];
  const cants: Cant[] = [];
  const rejects: Reject[] = [];
  let t = created + 10 * MIN;
  for (const p of [...people].sort((a, b) => a.joinedAt - b.joinedAt)) {
    if (p.kind === "named_guest") {
      // A named guest cannot vote; a stray row must never count (H7).
      if (chance(0.2)) votes.push({ personId: p.id, placeId: options[0]!.placeId, value: "in", kind: mode === "simple" ? "pick" : "vote", at: (t += MIN) });
      continue;
    }
    if (!chance(turnout)) continue;
    const at = Math.max(t, p.joinedAt) + MIN;
    t = at;
    if (mode === "simple") {
      votes.push({ personId: p.id, placeId: pickOf(options).placeId, value: "in", kind: "pick", at });
      if (chance(0.15)) votes.push({ personId: p.id, placeId: pickOf(options).placeId, value: "in", kind: "pick", at: at + MIN });
      if (chance(0.15)) rejects.push({ personId: p.id, placeId: pickOf(options).placeId, at: at + 2 * MIN });
    } else {
      for (const o of options) {
        if (turnout < 1 && chance(0.3)) continue;
        const value: VoteValue = pickOf(["in", "in", "maybe", "pass"] as const);
        votes.push({ personId: p.id, placeId: o.placeId, value, kind: "vote", at: at + options.indexOf(o) });
      }
      if (chance(0.1)) cants.push({ personId: p.id, placeId: pickOf(options).placeId, source: p.kind === "member" ? "member" : "guest", at });
    }
  }
  // Someone who dropped out after voting: their votes stay stored and must not count (H9).
  const now = chance(0.5) ? created + HOUR : table;
  return { input: { plan, people, options, votes, cants, now }, rejects, lateJoiners, guests };
}

function check(problems: SimProblem[], base: Omit<SimProblem, "limit" | "detail">, ok: boolean, limit: string, detail: () => string) {
  if (!ok) problems.push({ ...base, limit, detail: detail() });
}

function checkDecision(
  problems: SimProblem[],
  base: Omit<SimProblem, "limit" | "detail">,
  g: SimGroup,
  d: Decision,
  out: { placeId?: string; nextKind: string; rejected?: string[] },
) {
  const { options, people } = g.input;
  const nVoters = voters(people).length;
  const winner = out.placeId;
  if (winner !== undefined) {
    const o = options.find((x) => x.placeId === winner);
    check(problems, base, o !== undefined, "H2", () => `winner ${winner} is not an option`);
    check(problems, base, !o?.breaksLimit, "H1", () => `winner ${winner} breaks a limit`);
    check(problems, base, !d.removed.some((r) => r.placeId === winner), "H2", () => `winner ${winner} was removed`);
    check(problems, base, !(out.rejected ?? []).includes(winner), "H2", () => `winner ${winner} was turned down`);
    check(problems, base, d.why.line.trim().length > 0, "H3", () => "empty reason line");
    if (d.status === "decided") {
      check(problems, base, d.why.winner?.placeId === winner, "H3", () => `why names ${d.why.winner?.placeId}, winner ${winner}`);
      const others = d.ranking.filter((t) => t.placeId !== winner);
      check(problems, base, others.length === 0 || d.why.runnerUp !== undefined, "H3", () => "no runner-up although another place could win");
    }
    check(problems, base, out.nextKind !== "offer_new_options", "H4", () => "offer new options although a place can win");
  } else {
    check(problems, base, out.nextKind === "offer_new_options", "H4", () => `nothing can win but next is ${out.nextKind}`);
  }
  check(problems, base, out.nextKind.length > 0, "H4", () => "no next action");
  for (const t of d.ranking) {
    check(problems, base, t.in <= nVoters && t.picks <= nVoters && t.voters <= nVoters, "H7", () => `${t.placeId} counts above ${nVoters} voters`);
  }
  if (d.status === "decided" && winner !== undefined) {
    const w = d.ranking.find((t) => t.placeId === winner)!;
    if (base.mode === "simple") {
      for (const t of d.ranking) check(problems, base, w.picks >= t.picks, "H5", () => `${winner} ${w.picks} picks < ${t.placeId} ${t.picks}`);
    } else if (d.why.code !== "guard") {
      for (const t of d.ranking) {
        const guardedOut = t.voters > 0 && t.pass > t.voters / 2;
        if (!guardedOut) check(problems, base, w.in >= t.in, "H6", () => `${winner} ${w.in} In < ${t.placeId} ${t.in}`);
      }
    }
  }
}

/** Runs the simulation. Pure and deterministic: the same options give the same report. */
export function simulate(opts: SimOptions): SimReport {
  const sizes = opts.sizes ?? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const report: SimReport = {
    seed: opts.seed,
    runs: opts.runs,
    bySize: {},
    byMode: {},
    byWhy: {},
    byStatus: {},
    byNext: {},
    secondBest: 0,
    cases: { guests: 0, lateJoiners: 0, noVotes: 0, ties: 0, limits: 0 },
    problems: [],
  };
  for (let run = 0; run < opts.runs; run++) {
    const size = sizes[run % sizes.length]!;
    const g = makeGroup(opts.seed, run, size);
    const { plan } = g.input;
    const base = { run, size, mode: plan.mode };
    bump(report.bySize, size);
    bump(report.byMode, plan.mode);
    if (g.guests > 0) report.cases.guests++;
    if (g.lateJoiners > 0) report.cases.lateJoiners++;
    if (g.input.options.some((o) => o.breaksLimit)) report.cases.limits++;
    const can = new Set(voters(g.input.people).map((p) => p.id));
    if (!g.input.votes.some((v) => can.has(v.personId))) report.cases.noVotes++;

    // The vote (Simple mode's picks or the open vote).
    const r = voteResult(g.input);
    const all = everyoneVoted(g.input);
    check(report.problems, base, r.ready === (all || r.because === "time_ended"), "H8", () => `ready=${r.ready}, all voted=${all}, because=${r.because}`);
    const [first, second] = r.decision.ranking;
    if (first && second && (plan.mode === "simple" ? first.picks === second.picks : first.in === second.in)) report.cases.ties++;
    bump(report.byWhy, r.decision.why.code);
    bump(report.byStatus, r.decision.status);
    bump(report.byNext, r.next.kind);
    checkDecision(report.problems, base, g, r.decision, {
      ...(r.decision.placeId !== undefined ? { placeId: r.decision.placeId } : {}),
      nextKind: r.next.kind,
    });

    // Simply decide, with the rejects (Simple mode only).
    if (plan.mode === "simple") {
      const s = simplyDecide({ planId: plan.id, organiserId: plan.organiserId, people: g.input.people, options: g.input.options, votes: g.input.votes, rejects: g.rejects });
      if (s.secondBest) report.secondBest++;
      bump(report.byStatus, `simply:${s.status}`);
      bump(report.byNext, `simply:${s.next.kind}`);
      if (s.proposal) bump(report.byWhy, `simply:${s.proposal.why.code}`);
      const d: Decision = {
        status: s.status === "no_second_best" ? "nothing_passes" : s.status,
        ...(s.proposal ? { placeId: s.proposal.placeId } : {}),
        why: s.proposal?.why ?? { code: "no_picks_default", line: "Nothing left." },
        ranking: s.ranking,
        removed: [],
        organiserNotes: [],
      };
      checkDecision(report.problems, base, g, d, {
        ...(s.proposal ? { placeId: s.proposal.placeId } : {}),
        nextKind: s.next.kind,
        rejected: s.rejected,
      });
    }
  }
  return report;
}

/** The report as a few Markdown lines, for `docs/product/04-group-decision.md`. */
export function reportLines(r: SimReport): string[] {
  const kv = (m: Record<string | number, number>) =>
    Object.entries(m)
      .sort((a, b) => (typeof a[0] === "string" && typeof b[0] === "string" ? a[0].localeCompare(b[0], "en", { numeric: true }) : 0))
      .map(([k, v]) => `${k} ${v}`)
      .join(", ");
  return [
    `Seed \`${r.seed}\`, ${r.runs} made-up groups.`,
    `Group sizes: ${kv(r.bySize)}.`,
    `Modes: ${kv(r.byMode)}.`,
    `Cases: with guests ${r.cases.guests}, with late joiners ${r.cases.lateJoiners}, nobody answered ${r.cases.noVotes}, a tie on the top count ${r.cases.ties}, an option breaking a limit ${r.cases.limits}; Simply decide brought up a second best ${r.secondBest}.`,
    `Results: ${kv(r.byStatus)}.`,
    `Why lines: ${kv(r.byWhy)}.`,
    `Next actions: ${kv(r.byNext)}.`,
    `Hard limits broken: ${r.problems.length}.`,
  ];
}
