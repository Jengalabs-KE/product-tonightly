import type { PhoneHash } from '../privacy/hash.js';

/**
 * Venue claims by WhatsApp (B22, for the venue page B20). The claimant starts a claim on the venue
 * page and gets a short code. They send "CLAIM <code>" from the venue's own WhatsApp. The venue
 * wrote to us first, so no template and no prior opt-in are needed, and the message proves the
 * claimant controls the number on the listing.
 *
 * The API implements this against `venue_claims`; this mock is for tests and the simulator.
 */
export type ClaimCheck =
  | {
      ok: true;
      /** `claim`: the claim is now verified. `optin`: the venue confirmed the booking number its staff entered. */
      purpose: 'claim' | 'optin';
      claimId: string;
      placeId: string;
      venueName: string;
      /** The claimant also agreed, on the venue page, to receive booking requests on this number. */
      bookingOptIn: boolean;
      termsVersion: string;
      /** They asked for booking requests, but the venue terms are a draft: requests stay off and the reply says so. */
      termsNotFinal?: true;
    }
  /**
   * `needs_review`: the venue is already claimed by someone else, so a person checks before it changes hands.
   * `terms_not_final`: a booking-number code, while the venue terms are a draft. Nothing is switched on.
   */
  | { ok: false; reason: 'unknown_code' | 'wrong_number' | 'needs_review' | 'terms_not_final'; venueName?: string };

export interface ClaimClient {
  verifyByWhatsapp(input: { code: string; phoneHash: PhoneHash; at: Date }): Promise<ClaimCheck>;
}

export interface MockClaim {
  code: string;
  claimId: string;
  placeId: string;
  venueName: string;
  listedPhoneHash: PhoneHash;
  bookingOptIn: boolean;
  termsVersion: string;
  purpose?: 'claim' | 'optin';
  used?: boolean;
}

export class MockClaimClient implements ClaimClient {
  readonly claims: MockClaim[] = [];
  add(c: MockClaim): void {
    this.claims.push(c);
  }
  async verifyByWhatsapp(input: { code: string; phoneHash: PhoneHash }): Promise<ClaimCheck> {
    const c = this.claims.find((x) => x.code === input.code && !x.used);
    if (!c) return { ok: false, reason: 'unknown_code' };
    if (c.listedPhoneHash !== input.phoneHash) return { ok: false, reason: 'wrong_number', venueName: c.venueName };
    c.used = true;
    return { ok: true, purpose: c.purpose ?? 'claim', claimId: c.claimId, placeId: c.placeId, venueName: c.venueName, bookingOptIn: c.bookingOptIn, termsVersion: c.termsVersion };
  }
}
