/**
 * Append-only audit log for anything that touches a payment (`agent_actions`
 * in the data model). Each row carries the hash of the row before it, so a gap
 * or an edit shows. Rows hold IDs and digests, never phone numbers, receipt
 * codes or message text.
 */

import { digest, sha256Hex, canonicalJson } from "./hash.js";

export interface AuditInput {
  actor: string;
  onBehalfOf?: string;
  action: string;
  target: string;
  approvalId?: string;
  requestDigest?: string;
  responseDigest?: string;
  result: string;
}

export interface AuditRow extends AuditInput {
  seq: number;
  at: string;
  previousHash: string;
  rowHash: string;
}

const GENESIS = "0".repeat(64);

export class AuditLog {
  private readonly rows: AuditRow[] = [];

  append(input: AuditInput, now: Date): AuditRow {
    const previousHash = this.rows.at(-1)?.rowHash ?? GENESIS;
    const base = { ...input, seq: this.rows.length + 1, at: now.toISOString(), previousHash };
    const row: AuditRow = { ...base, rowHash: sha256Hex(previousHash + canonicalJson(base)) };
    this.rows.push(Object.freeze(row) as AuditRow);
    return row;
  }

  all(): readonly AuditRow[] {
    return this.rows.slice();
  }

  /** True when every row links to the one before and no row was changed. */
  static verify(rows: readonly AuditRow[]): boolean {
    let previous = GENESIS;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row) return false;
      if (row.seq !== i + 1 || row.previousHash !== previous) return false;
      const { rowHash, ...base } = row;
      if (sha256Hex(previous + canonicalJson(base)) !== rowHash) return false;
      previous = rowHash;
    }
    return true;
  }
}

export { digest };
