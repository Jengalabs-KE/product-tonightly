import { type Forget, Gateway, type GatewayDeps } from '../gateway.js';
import type { GatewayConfig } from '../config.js';
import { classify } from '../flows/scope-guard.js';
import type { PhoneHash } from '../privacy/hash.js';
import { normalisePhone } from '../privacy/redact.js';
import type { InboundEvent } from '../webhook/parse.js';
import { type BookingPort, MemoryBookingPort } from './booking.js';
import { PeopleService, type PeopleOptions } from './service.js';
import { FixtureSuggestions, NoSuggestions, reachesPeople, realSuggestionsOnly, type SuggestionProvider, withoutMadeUp } from './suggest.js';

export interface PeopleGatewayDeps extends GatewayDeps {
  people?: Partial<Omit<PeopleOptions, 'booking' | 'suggestions'>> & {
    booking?: BookingPort;
    suggestions?: SuggestionProvider;
    /** The switch for the whole flow (default on). Off: every message goes to the gateway as it did before. */
    enabled?: boolean;
  };
}

/**
 * The gateway with the 1:1 plan flow in front of the old user flows. On the people number, a message
 * that belongs to a plan (a plan start, JOIN for one of our plans, a tap with one of our ids, typed words
 * from someone in a plan) goes to `PeopleService`; everything else, and every STOP and START, goes to the
 * gateway as before. STOP is the gateway's: it records the opt-out and withdraws consent, and then the
 * people flow is told so that nothing more is sent from any plan.
 *
 * Nothing here sends to Meta except through the gateway's sender. With the simulator's fake transport
 * nothing leaves the machine.
 */
export class PeopleGateway extends Gateway {
  readonly people: PeopleService;
  readonly booking: BookingPort;
  /** Off: the gateway behaves as it did before this flow existed. */
  readonly peopleEnabled: boolean;
  /** Messages can reach a real phone: made-up places are never offered, whatever the settings say. */
  private readonly live: boolean;

  constructor(cfg: GatewayConfig, deps: PeopleGatewayDeps = {}) {
    const { people: opts, ...rest } = deps;
    super(cfg, rest);
    this.peopleEnabled = opts?.enabled ?? true;
    this.booking = opts?.booking ?? new MemoryBookingPort();
    this.live = reachesPeople(this.ctx.graph);
    const given = opts?.suggestions ?? (this.live ? new NoSuggestions() : new FixtureSuggestions());
    this.people = new PeopleService(this.ctx, { ...opts, booking: this.booking, suggestions: this.live ? realSuggestionsOnly(given) : given });
  }

  /** Plans saved by an earlier test run may hold invented places: they go before any message does. */
  private dropMadeUp(): void {
    if (this.live) for (const s of this.people.store.all()) withoutMadeUp(s);
  }

  override async handleEvent(ev: InboundEvent): Promise<boolean> {
    this.dropMadeUp();
    if (!this.peopleEnabled || ev.kind !== 'message' || this.lineOf(ev.phoneNumberId) !== 'people' || Number.isNaN(ev.at.getTime())) return super.handleEvent(ev);
    const c = this.ctx;
    const who = c.hasher.hash(ev.from);
    const intent = classify(ev.content);
    if (intent.kind === 'stop' || intent.kind === 'start') {
      const handled = await super.handleEvent(ev);
      if (intent.kind === 'stop') await this.people.onStop(who);
      return handled;
    }
    // The same book-keeping the gateway does for every message, so the reply has a number and a window.
    c.vault.put(who, normalisePhone(ev.from), ev.at);
    c.consent.markBack(who);
    c.windows.opened(who, ev.at, 'people');
    if (await this.people.handle(ev)) return true;
    return super.handleEvent(ev);
  }

  override async stopNumber(who: PhoneHash, sentAt: Date): Promise<void> {
    await super.stopNumber(who, sentAt);
    await this.people.onStop(who);
  }

  /** Run every minute with the gateway's own tick. With the flow off, the plans already open still finish. */
  override async tick(): Promise<void> {
    this.dropMadeUp();
    await super.tick();
    await this.people.tick();
  }

  /** Account deletion: the person leaves every plan here too (a plan they started ends, and its names go). */
  override async forgetPerson(memberRef: string, why: Forget = {}): Promise<boolean> {
    const h = this.ctx.contacts.resolve(memberRef);
    if (h) await this.people.forget(h);
    return super.forgetPerson(memberRef, why);
  }
}
