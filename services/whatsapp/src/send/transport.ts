/**
 * The HTTP edge to Meta's Graph API. `FetchTransport` talks to Meta; `FakeGraph` stands in
 * for it in tests and the simulator (no real keys exist yet).
 */
export interface GraphRequest {
  method: 'GET' | 'POST';
  path: string;
  body?: unknown;
}

export interface GraphResponse {
  status: number;
  json: unknown;
}

export interface GraphTransport {
  request(req: GraphRequest): Promise<GraphResponse>;
  download(url: string): Promise<{ status: number; bytes: Buffer; contentType?: string }>;
  /** True only for an in-memory stand-in that can never reach a real phone. Absent means it can. */
  readonly simulated?: true;
}

export class FetchTransport implements GraphTransport {
  constructor(
    private readonly baseUrl: string,
    private readonly accessToken: string,
    private readonly timeoutMs = 10_000,
  ) {}

  async request(req: GraphRequest): Promise<GraphResponse> {
    const res = await fetch(`${this.baseUrl}/${req.path.replace(/^\//, '')}`, {
      method: req.method,
      headers: { authorization: `Bearer ${this.accessToken}`, 'content-type': 'application/json' },
      ...(req.body !== undefined ? { body: JSON.stringify(req.body) } : {}),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text.slice(0, 500) };
    }
    return { status: res.status, json };
  }

  async download(url: string): Promise<{ status: number; bytes: Buffer; contentType?: string }> {
    const res = await fetch(url, { headers: { authorization: `Bearer ${this.accessToken}` }, signal: AbortSignal.timeout(this.timeoutMs) });
    const bytes = Buffer.from(await res.arrayBuffer());
    const contentType = res.headers.get('content-type');
    return { status: res.status, bytes, ...(contentType ? { contentType } : {}) };
  }
}

export interface SentRecord {
  messageId: string;
  to: string;
  body: Record<string, unknown>;
  /** Our phone number id it was sent from. */
  from?: string;
}

/**
 * In-memory stand-in for the Graph API. Records every message, hands out wamids, serves media
 * and can be told to fail the next N calls with a given error (for retry tests).
 */
export class FakeGraph implements GraphTransport {
  /** Nothing sent here leaves the machine. Only a transport that says so may carry made-up places (people/suggest.ts). */
  readonly simulated = true as const;
  readonly sent: SentRecord[] = [];
  readonly calls: GraphRequest[] = [];
  private seq = 0;
  private failures: Array<{ status: number; code?: number; message?: string }> = [];
  private readonly media = new Map<string, { bytes: Buffer; mimeType: string }>();

  private readonly numbers: string[];
  /** One or more of our phone number ids (the people number, and the venue number if set up). */
  constructor(phoneNumberId: string | string[] = '100000000000001') {
    this.numbers = Array.isArray(phoneNumberId) ? phoneNumberId : [phoneNumberId];
  }

  failNext(times: number, status: number, code?: number, message = 'fake failure'): void {
    for (let i = 0; i < times; i++) this.failures.push({ status, ...(code !== undefined ? { code } : {}), message });
  }

  addMedia(id: string, bytes: Buffer, mimeType: string): void {
    this.media.set(id, { bytes, mimeType });
  }

  async request(req: GraphRequest): Promise<GraphResponse> {
    this.calls.push(req);
    const fail = this.failures.shift();
    if (fail) return { status: fail.status, json: { error: { message: fail.message, code: fail.code ?? fail.status, type: 'OAuthException' } } };
    const from = req.method === 'POST' ? this.numbers.find((n) => req.path === `${n}/messages`) : undefined;
    if (from) {
      const body = req.body as Record<string, unknown>;
      const messageId = `wamid.OUT${String(++this.seq).padStart(3, '0')}`;
      this.sent.push({ messageId, to: String(body.to), body, from });
      return { status: 200, json: { messaging_product: 'whatsapp', contacts: [{ input: body.to, wa_id: body.to }], messages: [{ id: messageId }] } };
    }
    if (req.method === 'GET') {
      const id = req.path.replace(/^\//, '');
      const m = this.media.get(id);
      if (!m) return { status: 404, json: { error: { message: 'media not found', code: 100 } } };
      return { status: 200, json: { id, url: `https://fake-media.example/${id}`, mime_type: m.mimeType, file_size: m.bytes.length } };
    }
    return { status: 400, json: { error: { message: `unexpected ${req.method} ${req.path}`, code: 100 } } };
  }

  async download(url: string): Promise<{ status: number; bytes: Buffer; contentType?: string }> {
    const id = url.split('/').pop() ?? '';
    const m = this.media.get(id);
    if (!m) return { status: 404, bytes: Buffer.alloc(0) };
    return { status: 200, bytes: m.bytes, contentType: m.mimeType };
  }

  /** Messages sent to one number, newest last. */
  to(phone: string): SentRecord[] {
    return this.sent.filter((s) => s.to === phone);
  }

  last(phone?: string): SentRecord | undefined {
    const list = phone ? this.to(phone) : this.sent;
    return list[list.length - 1];
  }
}
