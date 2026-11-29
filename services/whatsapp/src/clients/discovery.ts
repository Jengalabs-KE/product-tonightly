/**
 * The discovery pipeline's verification queue (services/discovery, built in parallel).
 * A forwarded poster becomes a candidate event; the pipeline reads it with a vision model,
 * matches or creates an "Unconfirmed" event, and a human or the verifier publishes it.
 */
export interface PosterCandidate {
  candidateId: string;
  kind: 'poster';
  source: 'whatsapp_forward';
  media: { storageKey: string; sha256: string; mimeType: string; bytes: number };
  /** The caption with phone numbers removed. */
  caption?: string;
  receivedAt: Date;
  /** Opaque ref of the person who sent it ("wa:ph_..."), so they can see it labelled and ask for deletion. */
  submitterRef: string;
  consent: { kind: 'poster_use'; noticeVersion: string; at: Date };
  forwarded: boolean;
}

export interface DiscoveryQueueClient {
  submitPoster(c: PosterCandidate): Promise<{ accepted: boolean; queueId?: string; reason?: string }>;
}

export class MockDiscoveryQueue implements DiscoveryQueueClient {
  readonly items: PosterCandidate[] = [];
  async submitPoster(c: PosterCandidate): Promise<{ accepted: boolean; queueId?: string }> {
    this.items.push(c);
    return { accepted: true, queueId: `dq_${this.items.length}` };
  }
}
