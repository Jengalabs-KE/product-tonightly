/**
 * Trust score v0 (feature A11; docs/product/06, Fake review defence). An internal number from 0 to
 * 1 per person, never shown. It sets how much their Takes weigh and feeds the fake-review checks.
 *
 * Signals: account age, verified visits, review history, how often others find their Takes
 * helpful, upheld reports against them, Takes removed for breaking the rules, open pattern flags,
 * and whether their own reports turn out right.
 */
export interface TrustSignals {
  /** A web guest has no phone-verified app account. */
  kind: "member" | "guest";
  suspended: boolean;
  accountAgeDays: number;
  /** Live Takes. */
  takes: number;
  /** Live Takes at level v1 or above. */
  verifiedTakes: number;
  /** Different people who marked their Takes Helpful or "Thanks to you, I found this". */
  helpfulFrom: number;
  /** Reports against their Takes, comments or account that a moderator upheld, last 365 days. */
  upheldAgainst: number;
  /** Their Takes removed for fake or paid-for reviews, last 365 days. */
  removedForFraud: number;
  /** Open fake-review pattern flags on their Takes. */
  openPatternFlags: number;
  /** Reports they filed that were acted on / dismissed, last 365 days. */
  reportsActioned: number;
  reportsDismissed: number;
}

export interface TrustResult {
  score: number;
  parts: Record<string, number>;
}

const share = (n: number, full: number) => Math.min(Math.max(n, 0), full) / full;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

export const TRUST_V0 = {
  baseMember: 0.35,
  baseGuest: 0.2,
  age: 0.15, // full at 180 days
  ageFullDays: 180,
  verified: 0.2, // full at 10 verified Takes
  verifiedFull: 10,
  history: 0.05, // full at 20 Takes
  historyFull: 20,
  helpful: 0.15, // full at 25 people
  helpfulFull: 25,
  goodReporter: 0.05, // full at 5 reports acted on
  upheldEach: 0.15,
  upheldCap: 0.45,
  fraudEach: 0.25,
  fraudCap: 0.5,
  flagEach: 0.1,
  flagCap: 0.2,
  /** Dismissed reports beyond the acted-on ones, plus this slack, start to cost. */
  falseReportSlack: 3,
  falseReporter: 0.1, // full at 5 over the slack
} as const;

export function trustScore(s: TrustSignals): TrustResult {
  const T = TRUST_V0;
  if (s.suspended) return { score: 0, parts: { suspended: 0 } };
  const parts: Record<string, number> = {
    base: s.kind === "member" ? T.baseMember : T.baseGuest,
    age: T.age * share(s.accountAgeDays, T.ageFullDays),
    verified: T.verified * share(s.verifiedTakes, T.verifiedFull),
    history: T.history * share(s.takes, T.historyFull),
    helpful: T.helpful * share(s.helpfulFrom, T.helpfulFull),
    goodReporter: T.goodReporter * share(s.reportsActioned, 5),
    upheld: -Math.min(T.upheldCap, T.upheldEach * Math.max(0, s.upheldAgainst)),
    fraud: -Math.min(T.fraudCap, T.fraudEach * Math.max(0, s.removedForFraud)),
    flags: -Math.min(T.flagCap, T.flagEach * Math.max(0, s.openPatternFlags)),
    falseReports: -T.falseReporter * share(s.reportsDismissed - s.reportsActioned - T.falseReportSlack, 5),
  };
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  for (const k of Object.keys(parts)) parts[k] = round3(parts[k]!);
  return { score: round3(Math.min(1, Math.max(0, total))), parts };
}

/** "Trusted Taster" (A12, V1 badge): trust above the line and at least 10 verified Takes. */
export function isTrustedTaster(score: number, verifiedTakes: number, line = 0.8): boolean {
  return score >= line && verifiedTakes >= 10;
}
