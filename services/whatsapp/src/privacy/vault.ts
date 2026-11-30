import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { PhoneHash } from './hash.js';

/**
 * The only place a raw phone number is kept, encrypted with AES-256-GCM.
 * It is read only at send time. Deleting an entry (opt-out plus retention, or account
 * deletion) means nothing in this service can message that person again.
 */
export interface ContactVault {
  put(hash: PhoneHash, phone: string, at: Date): void;
  get(hash: PhoneHash): string | undefined;
  delete(hash: PhoneHash): boolean;
  lastSeen(hash: PhoneHash): Date | undefined;
  touch(hash: PhoneHash, at: Date): void;
  entries(): Array<{ hash: PhoneHash; lastSeen: Date }>;
}

interface Sealed {
  iv: Buffer;
  tag: Buffer;
  data: Buffer;
  lastSeen: Date;
}

export class EncryptedContactVault implements ContactVault {
  private readonly key: Buffer;
  private readonly rows = new Map<PhoneHash, Sealed>();

  constructor(keyHex: string) {
    const key = Buffer.from(keyHex, 'hex');
    if (key.length !== 32) throw new Error('CONTACT_VAULT_KEY must be 32 bytes of hex (64 characters)');
    this.key = key;
  }

  put(hash: PhoneHash, phone: string, at: Date): void {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(hash));
    const data = Buffer.concat([cipher.update(phone, 'utf8'), cipher.final()]);
    this.rows.set(hash, { iv, tag: cipher.getAuthTag(), data, lastSeen: at });
  }

  get(hash: PhoneHash): string | undefined {
    const row = this.rows.get(hash);
    if (!row) return undefined;
    const decipher = createDecipheriv('aes-256-gcm', this.key, row.iv);
    decipher.setAAD(Buffer.from(hash));
    decipher.setAuthTag(row.tag);
    return Buffer.concat([decipher.update(row.data), decipher.final()]).toString('utf8');
  }

  delete(hash: PhoneHash): boolean {
    return this.rows.delete(hash);
  }

  lastSeen(hash: PhoneHash): Date | undefined {
    return this.rows.get(hash)?.lastSeen;
  }

  touch(hash: PhoneHash, at: Date): void {
    const row = this.rows.get(hash);
    if (row) row.lastSeen = at;
  }

  entries(): Array<{ hash: PhoneHash; lastSeen: Date }> {
    return [...this.rows.entries()].map(([hash, r]) => ({ hash, lastSeen: r.lastSeen }));
  }

  /** The sealed form (iv, tag, ciphertext as one base64 string), for storage outside this process. */
  sealed(hash: PhoneHash): { sealed: string; lastSeen: Date } | undefined {
    const r = this.rows.get(hash);
    return r ? { sealed: Buffer.concat([r.iv, r.tag, r.data]).toString('base64'), lastSeen: r.lastSeen } : undefined;
  }

  /** Loads a sealed entry back. It is checked against the key and the hash at once. */
  loadSealed(hash: PhoneHash, sealed: string, lastSeen: Date): void {
    const b = Buffer.from(sealed, 'base64');
    if (b.length < 29) throw new Error('sealed contact is too short');
    this.rows.set(hash, { iv: b.subarray(0, 12), tag: b.subarray(12, 28), data: b.subarray(28), lastSeen });
    this.get(hash); // throws if the key or the hash does not match
  }

  /** For tests: proves the stored bytes are not the plain number. */
  rawBytes(hash: PhoneHash): Buffer | undefined {
    return this.rows.get(hash)?.data;
  }
}
