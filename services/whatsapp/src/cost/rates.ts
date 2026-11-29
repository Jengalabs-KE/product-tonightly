/**
 * WhatsApp Business Platform prices for Kenya. Kenya has no rate of its own; Meta bills it at
 * the "Rest of Africa" rate. Source: knowledge/research/2026-11-29-ask-anything-finder-research.md,
 * section 4.0 (reported by Kenyans.co.ke and Tech-ish; not yet checked against Meta's rate card CSV).
 *
 * Since 1 July 2025 Meta bills per delivered template message, by category. Messages the person
 * sends us are free. Replies inside the 24-hour window ("service") are free up to 1,000 a month per
 * number, then reported at about the utility rate from 1 Oct 2026. Utility templates delivered while
 * the person's 24-hour window is open are free (Meta pricing docs).
 *
 * Update these numbers from Meta's rate card before launch; the meter reconciles against the
 * `pricing` block Meta sends on each status webhook, so the true category is always used.
 */
export interface RateCard {
  market: string;
  currency: 'USD';
  utility: number;
  marketing: number;
  authentication: number;
  /** Per service reply above the free monthly allowance. */
  service: number;
  serviceFreePerMonth: number;
  confirmed: boolean;
  notes: string[];
}

export const REST_OF_AFRICA: RateCard = {
  market: 'Rest of Africa (Kenya)',
  currency: 'USD',
  utility: 0.004,
  marketing: 0.0248,
  authentication: 0.004,
  service: 0.004,
  serviceFreePerMonth: 1000,
  confirmed: false,
  notes: [
    'utility about KES 0.52 a message; one source gives USD 0.0044',
    'marketing about KES 3.2 a message',
    'authentication rate for Kenya not found: assumed equal to utility (this service sends none)',
    'service replies above 1,000 a month: reported at about the utility rate from 1 Oct 2026',
  ],
};

/** KES per USD, only for display in reports. */
export const KES_PER_USD = 129;
