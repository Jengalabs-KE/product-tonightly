import type { PhoneHash } from './hash.js';

/**
 * Append-only consent log (Kenya Data Protection Act 2019: record every consent with
 * time and version; allow withdrawal at any time). Rows hold the phone hash, never the number.
 */
export type ConsentKind =
  /** Plan updates and reminders on WhatsApp (utility templates) for plans the person joined. */
  | 'wa_plan_updates'
  /** Marketing templates (for example weekend picks, the Take prompt). Separate from plan updates. */
  | 'wa_marketing'
  /** Using posters the person forwards to add events to Tonightly. */
  | 'poster_use'
  /** A venue agreeing to receive booking requests from Tonightly on WhatsApp. */
  | 'venue_booking_requests';

export type ConsentSource = 'whatsapp_reply' | 'app_settings' | 'venue_claim_flow' | 'phone_call' | 'email' | 'ops';

export interface ConsentRecord {
  subject: PhoneHash;
  kind: ConsentKind;
  granted: boolean;
  source: ConsentSource;
  /** Version of the notice text the person saw, for example "wa-join-v1". */
  noticeVersion: string;
  at: Date;
  /** Who recorded it when not the person themselves (ops staff id, venue claim id). */
  recordedBy?: string;
  /** Pointer to evidence (claim id, call note id). Never the evidence itself. */
  evidenceRef?: string;
}

export class ConsentLog {
  private readonly rows: ConsentRecord[] = [];

  record(row: ConsentRecord): void {
    this.rows.push({ ...row });
  }

  /** Latest decision for this subject and kind wins. No record means no consent. */
  has(subject: PhoneHash, kind: ConsentKind): boolean {
    return this.latest(subject, kind)?.granted ?? false;
  }

  latest(subject: PhoneHash, kind: ConsentKind): ConsentRecord | undefined {
    for (let i = this.rows.length - 1; i >= 0; i--) {
      const r = this.rows[i]!;
      if (r.subject === subject && r.kind === kind) return r;
    }
    return undefined;
  }

  /** Withdraw every consent at once (STOP). */
  withdrawAll(subject: PhoneHash, source: ConsentSource, noticeVersion: string, at: Date): ConsentKind[] {
    const withdrawn: ConsentKind[] = [];
    for (const kind of ['wa_plan_updates', 'wa_marketing', 'poster_use', 'venue_booking_requests'] as ConsentKind[]) {
      if (this.has(subject, kind)) {
        this.record({ subject, kind, granted: false, source, noticeVersion, at });
        withdrawn.push(kind);
      }
    }
    return withdrawn;
  }

  history(subject: PhoneHash): ConsentRecord[] {
    return this.rows.filter((r) => r.subject === subject).map((r) => ({ ...r }));
  }

  all(): readonly ConsentRecord[] {
    return this.rows;
  }

  /** Retention: drop rows for a subject (used only after the retention period ends). */
  purgeSubjectBefore(subject: PhoneHash, before: Date): number {
    let removed = 0;
    for (let i = this.rows.length - 1; i >= 0; i--) {
      const r = this.rows[i]!;
      if (r.subject === subject && r.at < before) {
        this.rows.splice(i, 1);
        removed++;
      }
    }
    return removed;
  }
}
