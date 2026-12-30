import { randomUUID } from 'node:crypto';
import { compact, type Snapshot } from '../store/snapshot.js';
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
  /** Using posters the person forwards to add events to Plansy. */
  | 'poster_use'
  /** A venue agreeing to receive booking requests from Plansy on WhatsApp. */
  | 'venue_booking_requests';

export type ConsentSource = 'whatsapp_reply' | 'app_settings' | 'venue_claim_flow' | 'phone_call' | 'email' | 'ops';

export interface ConsentRecord {
  /** Set when the row is recorded; the row's key in the database. */
  id?: string;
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
  /**
   * When the person's number was forgotten; consent rows are kept a fixed time after that. `back`: they are here
   * again, so their rows stay. The time stays too: what they sent before it is about what was forgotten.
   */
  private readonly goneAt = new Map<PhoneHash, { at: Date; back: boolean }>();

  markGone(subject: PhoneHash, at: Date): void {
    const known = this.goneAt.get(subject)?.at;
    this.goneAt.set(subject, { at: known && known > at ? known : at, back: false });
  }

  /** What we held about the person was forgotten, and the number stays (a venue's): nothing of the log ends by this. */
  markForgotten(subject: PhoneHash, at: Date): void {
    const known = this.goneAt.get(subject)?.at;
    this.goneAt.set(subject, { at: known && known > at ? known : at, back: true });
  }

  /** The person wrote to us again or was registered again: their consent proof is live again. */
  markBack(subject: PhoneHash): void {
    const gone = this.goneAt.get(subject);
    if (gone) gone.back = true;
  }

  /** When this number was last forgotten, also if the person is back since. */
  forgottenAt(subject: PhoneHash): Date | undefined {
    return this.goneAt.get(subject)?.at;
  }

  /** Drops every row of subjects whose number went more than `keepMs` ago. */
  purgeGone(now: Date, keepMs: number): number {
    let removed = 0;
    for (const [subject, { at, back }] of this.goneAt) {
      if (now.getTime() - at.getTime() < keepMs) continue;
      if (!back) for (let i = this.rows.length - 1; i >= 0; i--) {
        if (this.rows[i]!.subject === subject && this.rows[i]!.at <= at) {
          this.rows.splice(i, 1);
          removed++;
        }
      }
      this.goneAt.delete(subject);
    }
    return removed;
  }

  record(row: ConsentRecord): void {
    this.rows.push({ ...row, id: row.id ?? randomUUID() });
    if (row.granted) this.markBack(row.subject);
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

  exportRows(s: Snapshot): void {
    for (const r of this.rows) {
      s.consent.set(
        r.id!,
        compact({ subject: r.subject, kind: r.kind, granted: r.granted, source: r.source, noticeVersion: r.noticeVersion, at: r.at.toISOString(), recordedBy: r.recordedBy, evidenceRef: r.evidenceRef }),
      );
    }
    for (const [subject, { at, back }] of this.goneAt) s.consentGone.set(subject, { at: at.toISOString(), ...(back ? { back } : {}) });
  }

  importRows(s: Snapshot): void {
    const rows = [...s.consent.entries()].map(([id, raw]) => {
      const r = raw as Omit<ConsentRecord, 'at'> & { at: string };
      return { ...r, id, at: new Date(r.at) } as ConsentRecord;
    });
    // Order matters: the latest row for a subject and kind wins. The rows come in the order they were
    // recorded, and stay in it: by time, a clock that stepped back would bring an older answer back.
    this.rows.push(...rows);
    for (const [subject, raw] of s.consentGone) {
      const r = raw as { at: string; back?: boolean };
      this.goneAt.set(subject as PhoneHash, { at: new Date(r.at), back: r.back === true });
    }
  }

}
