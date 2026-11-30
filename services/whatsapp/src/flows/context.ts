import type { ClaimClient } from '../clients/claims.js';
import type { DiscoveryQueueClient } from '../clients/discovery.js';
import type { HuddleClient } from '../clients/huddle.js';
import type { TillyClient } from '../clients/tilly.js';
import type { GatewayConfig } from '../config.js';
import type { CostMeter } from '../cost/meter.js';
import type { ConsentLog } from '../privacy/consent.js';
import { memberRefFor, type PhoneHash, type PhoneHasher } from '../privacy/hash.js';
import type { OptOutList } from '../privacy/optout.js';
import type { ContactVault } from '../privacy/vault.js';
import type { Sender } from '../send/sender.js';
import type { StatusTracker } from '../send/status.js';
import type { GraphTransport } from '../send/transport.js';
import type { ServiceWindows } from '../send/windows.js';
import type { MediaStore } from '../store/media.js';
import type { BookingStore, PendingPosters, PlanThreads, VenueDirectory } from '../store/state.js';
import type { Snapshot } from '../store/snapshot.js';
import type { Clock } from '../util/clock.js';
import type { Logger } from '../util/logger.js';

/** Everything a flow may use. Built once in gateway.ts. */
export interface FlowContext {
  cfg: GatewayConfig;
  clock: Clock;
  logger: Logger;
  hasher: PhoneHasher;
  vault: ContactVault;
  consent: ConsentLog;
  optOut: OptOutList;
  windows: ServiceWindows;
  statuses: StatusTracker;
  meter: CostMeter;
  sender: Sender;
  graph: GraphTransport;
  huddle: HuddleClient;
  tilly: TillyClient;
  discovery: DiscoveryQueueClient;
  claims: ClaimClient;
  media: MediaStore;
  threads: PlanThreads;
  venues: VenueDirectory;
  bookings: BookingStore;
  pendingPosters: PendingPosters;
  contacts: ContactLinks;
  posterCounts: Map<string, number>;
}

/**
 * Maps member refs to phone hashes. WhatsApp guests have refs "wa:ph_..." that carry the hash.
 * App users who turned on WhatsApp updates are linked by the app through `registerContact`.
 */
export class ContactLinks {
  private readonly links = new Map<string, PhoneHash>();
  link(memberRef: string, hash: PhoneHash): void {
    this.links.set(memberRef, hash);
  }
  resolve(memberRef: string): PhoneHash | undefined {
    if (memberRef.startsWith('wa:ph_')) return memberRef.slice(3) as PhoneHash;
    return this.links.get(memberRef);
  }
  /** All refs that point at this person (their WhatsApp ref and any linked app ref). */
  refsFor(hash: PhoneHash): string[] {
    const refs = [memberRefFor(hash)];
    for (const [ref, h] of this.links) if (h === hash) refs.push(ref);
    return refs;
  }
  forget(hash: PhoneHash): void {
    for (const [ref, h] of this.links) if (h === hash) this.links.delete(ref);
  }
  /** Removes one app link (the person turned WhatsApp updates off in the app). */
  unlink(memberRef: string): void {
    this.links.delete(memberRef);
  }
  exportRows(s: Snapshot): void {
    for (const [ref, h] of this.links) s.link.set(ref, { hash: h });
  }
  importRows(s: Snapshot): void {
    for (const [ref, raw] of s.link) this.links.set(ref, (raw as { hash: PhoneHash }).hash);
  }
}
