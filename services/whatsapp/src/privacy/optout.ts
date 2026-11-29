import type { PhoneHash } from './hash.js';

/**
 * Opted-out numbers, by hash. Kept even after the contact is deleted, so we never
 * message the person again by mistake (the hash alone cannot be used to message anyone).
 */
export class OptOutList {
  private readonly rows = new Map<PhoneHash, Date>();
  add(hash: PhoneHash, at: Date): void {
    if (!this.rows.has(hash)) this.rows.set(hash, at);
  }
  remove(hash: PhoneHash): void {
    this.rows.delete(hash);
  }
  has(hash: PhoneHash): boolean {
    return this.rows.has(hash);
  }
  since(hash: PhoneHash): Date | undefined {
    return this.rows.get(hash);
  }
}
