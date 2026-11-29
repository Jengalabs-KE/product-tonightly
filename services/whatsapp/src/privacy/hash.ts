import { createHmac } from 'node:crypto';
import { normalisePhone } from './redact.js';

/**
 * Phone numbers are keyed everywhere by a keyed hash (HMAC-SHA256 with a secret pepper),
 * never by the number itself. Without the pepper the hash cannot be reversed by
 * trying every Kenyan number. The raw number lives only in the ContactVault, encrypted,
 * because it is needed to send a message.
 */
export type PhoneHash = `ph_${string}`;

export class PhoneHasher {
  constructor(private readonly pepper: string) {
    if (pepper.length < 16) throw new Error('PHONE_HASH_PEPPER must be at least 16 characters');
  }
  hash(phone: string): PhoneHash {
    const digits = normalisePhone(phone);
    if (digits.length < 8) throw new Error('not a phone number');
    return `ph_${createHmac('sha256', this.pepper).update(digits).digest('hex').slice(0, 32)}`;
  }
}

/** The member reference the Huddle engine sees for a WhatsApp guest. */
export function memberRefFor(hash: PhoneHash): string {
  return `wa:${hash}`;
}
