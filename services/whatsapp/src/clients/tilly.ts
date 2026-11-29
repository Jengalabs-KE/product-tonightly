/**
 * What this service tells the Tilly agents service (services/agents, built in parallel).
 * The booking agent and plan manager own the decisions; the gateway reports what venues and
 * members said and did on WhatsApp. An adapter maps these onto the agents service's API later.
 */
export type BookingEvent =
  | { type: 'request_sent'; bookingId: string; at: Date }
  | { type: 'request_queued'; bookingId: string; at: Date; sendAt: Date }
  | { type: 'venue_confirmed'; bookingId: string; at: Date; slot: Date; code: string }
  | { type: 'venue_declined'; bookingId: string; at: Date }
  | { type: 'venue_counter_offer'; bookingId: string; at: Date; offered: Date; confidence: number }
  | { type: 'counter_accepted'; bookingId: string; at: Date; byMemberRef: string }
  | { type: 'counter_declined'; bookingId: string; at: Date; byMemberRef: string }
  | { type: 'venue_followed_up'; bookingId: string; at: Date }
  | { type: 'venue_no_reply'; bookingId: string; at: Date; stage: 'gave_up' | 'hard_stop' }
  | { type: 'needs_human'; bookingId: string; at: Date; reason: string }
  | { type: 'delivery_failed'; bookingId: string; at: Date; errorCodes: number[] }
  | { type: 'venue_opted_out'; venueId: string; at: Date; closedBookings: string[] };

export type MemberEvent =
  | { type: 'joined'; planId: string; memberRef: string; at: Date }
  | { type: 'cant_make_it'; planId: string; memberRef: string; at: Date }
  | { type: 'back_in'; planId: string; memberRef: string; at: Date }
  | { type: 'running_late'; planId: string; memberRef: string; at: Date }
  | { type: 'opted_out'; memberRef: string; at: Date };

export interface TillyClient {
  bookingEvent(e: BookingEvent): Promise<void>;
  memberEvent(e: MemberEvent): Promise<void>;
}

export class MockTillyClient implements TillyClient {
  readonly bookingEvents: BookingEvent[] = [];
  readonly memberEvents: MemberEvent[] = [];
  async bookingEvent(e: BookingEvent): Promise<void> {
    this.bookingEvents.push(e);
  }
  async memberEvent(e: MemberEvent): Promise<void> {
    this.memberEvents.push(e);
  }
  lastBooking(): BookingEvent | undefined {
    return this.bookingEvents[this.bookingEvents.length - 1];
  }
}
