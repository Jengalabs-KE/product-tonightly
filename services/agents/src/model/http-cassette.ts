/**
 * Recorded HTTP exchanges ("cassettes") for testing model adapters without a network or a key.
 *
 * - `replayFetch` plays back recorded responses in order and keeps every request it saw.
 * - `recordingFetch` wraps a real fetch and saves each exchange, with the
 *   authorization header removed, so a live run can be turned into a cassette.
 */
export interface CassetteExchange {
  request: { url: string; body?: unknown };
  response: { status: number; headers?: Record<string, string>; body: unknown };
}

export interface Cassette {
  name: string;
  /** Where the response shape came from (host docs, or a live recording with its date). */
  note: string;
  exchanges: CassetteExchange[];
}

export interface SeenRequest {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

export function replayFetch(cassette: Cassette): { fetch: typeof fetch; seen: SeenRequest[] } {
  const seen: SeenRequest[] = [];
  let i = 0;
  const impl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
    seen.push({ url, headers, body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown> });
    const ex = cassette.exchanges[i++];
    if (!ex) throw new Error(`Cassette "${cassette.name}" has no exchange ${i}`);
    if (ex.request.url !== url) throw new Error(`Cassette "${cassette.name}" expected ${ex.request.url}, got ${url}`);
    if (ex.response.status === 0) throw new TypeError('fetch failed'); // a recorded network error
    const text = typeof ex.response.body === 'string' ? ex.response.body : JSON.stringify(ex.response.body);
    return new Response(text, { status: ex.response.status, headers: ex.response.headers });
  }) as typeof fetch;
  return { fetch: impl, seen };
}

export function recordingFetch(inner: typeof fetch = fetch): { fetch: typeof fetch; exchanges: CassetteExchange[] } {
  const exchanges: CassetteExchange[] = [];
  const impl = (async (input: string | URL | Request, init?: RequestInit) => {
    const res = await inner(input, init);
    // Anything secret-looking from the request: the auth header's value and any key in the URL.
    const secrets = secretsOf(String(input), init?.headers);
    const scrub = (t: string) => secrets.reduce((acc, k) => acc.split(k).join('[key]'), t);
    const authFailed = res.status === 401 || res.status === 403;
    const text = authFailed ? '{"error":{"message":"[auth error body not recorded]"}}' : scrub(await res.clone().text());
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {
      /* keep text */
    }
    const headers: Record<string, string> = {};
    const ra = res.headers.get('retry-after');
    if (ra) headers['retry-after'] = ra;
    // Request headers are not stored at all.
    exchanges.push({
      request: { url: scrub(String(input)), body: JSON.parse(scrub(String(init?.body ?? '{}'))) },
      response: { status: res.status, headers, body },
    });
    return res;
  }) as typeof fetch;
  return { fetch: impl, exchanges };
}

function secretsOf(url: string, headers: RequestInit['headers']): string[] {
  const out: string[] = [];
  const h = new Headers(headers ?? {});
  for (const name of ['authorization', 'x-api-key', 'api-key']) {
    const v = h.get(name);
    if (!v) continue;
    out.push(v);
    const bare = v.replace(/^(Bearer|Basic|Token)\s+/i, '');
    if (bare && bare !== v) out.push(bare);
  }
  try {
    for (const [k, v] of new URL(url).searchParams) if (/key|token|secret/i.test(k) && v) out.push(v);
  } catch {
    /* not a URL */
  }
  return out.filter((v) => v.length >= 6).sort((a, b) => b.length - a.length);
}
