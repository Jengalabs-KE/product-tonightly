/**
 * Append-only audit log (doc 07, rule 6): what each agent saw, did, sent and spent.
 * Users can see their own history; ops can see everything.
 * Details are redacted for personal data before they are stored.
 */
import { redactPII } from '../guardrails/pii.js';
import type { Clock } from '../util/clock.js';

export type Actor = 'user' | 'agent' | 'venue' | 'system' | 'ops';

export interface AuditEntry {
  seq: number;
  at: string;
  subjectId: string; // request, booking or plan id
  userId?: string;
  actor: Actor;
  action: string;
  detail: Record<string, unknown>;
  costUsd?: number;
}

export class AuditLog {
  private entries: AuditEntry[] = [];
  constructor(private readonly clock: Clock) {}

  write(e: Omit<AuditEntry, 'seq' | 'at'>): AuditEntry {
    const entry: AuditEntry = Object.freeze({
      ...e,
      detail: redactDetail(e.detail),
      seq: this.entries.length + 1,
      at: this.clock.now().toISOString(),
    }) as AuditEntry;
    this.entries.push(entry);
    return entry;
  }

  forSubject(subjectId: string): AuditEntry[] {
    return this.entries.filter((e) => e.subjectId === subjectId);
  }

  /** A user's own agent history. */
  forUser(userId: string): AuditEntry[] {
    return this.entries.filter((e) => e.userId === userId);
  }

  all(): readonly AuditEntry[] {
    return this.entries;
  }
}

function redactDetail(d: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(d)) {
    if (typeof v === 'string') out[k] = redactPII(v);
    else if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = redactDetail(v as Record<string, unknown>);
    else out[k] = v;
  }
  return out;
}
