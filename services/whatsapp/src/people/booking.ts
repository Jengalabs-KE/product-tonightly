/**
 * Where "Book" goes. The people flow hands the plan to the booking flow (services/agents, B29); it does
 * not write to a venue and has no way to: the port takes no venue number and no sender. The booking flow
 * then asks the organiser to approve the request (`apps/api/src/modules/approvals`, plan/01 6.4) before
 * anything is sent to a venue on the venue number.
 */
export interface HandoffRequest {
  sessionId: string;
  /** The code in the plan link, for the app. */
  code: string;
  /** `wa:ph_...` of the organiser (never a phone number). */
  organiserRef: string;
  placeName: string;
  slot: Date;
  partySize: number;
  occasion: string;
  requestedAt: Date;
}

export type HandoffResult = { ok: true; ref: string } | { ok: false; reason: string };

export interface BookingPort {
  handOff(req: HandoffRequest): Promise<HandoffResult>;
}

/** Records hand-offs in memory (tests and the simulator). */
export class MemoryBookingPort implements BookingPort {
  readonly requests: HandoffRequest[] = [];
  failNext = false;
  async handOff(req: HandoffRequest): Promise<HandoffResult> {
    if (this.failNext) {
      this.failNext = false;
      return { ok: false, reason: 'booking_unavailable' };
    }
    this.requests.push(req);
    return { ok: true, ref: `handoff_${this.requests.length}` };
  }
}
