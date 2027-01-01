/**
 * Web search for finder level 2 (plan/10 section 9): the Brave Search API, licensed, with its free
 * monthly credit (about 1,000 searches), then about $5 per 1,000.
 *
 * No key exists yet (the founder makes one on 3 Jan). The key comes from the environment at run
 * time, is sent only to Brave, and never appears in errors or logs. Results are kept for 1 hour at
 * most (the finder's search cache): the standard plan gives no storage rights.
 */
import type { Costed, ToolFailure, WebResult, WebSearch } from '../tools/interfaces.js';

export interface BraveOptions {
  apiKey: string;
  /** US$ per search, for the budget breaker. Counted even inside the free credit, so the breaker is never late. */
  pricePerCall?: number;
  /** Default https://api.search.brave.com/res/v1/web/search */
  endpoint?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export class LiveToolError extends Error implements ToolFailure {
  constructor(
    message: string,
    readonly temporary: boolean,
    readonly code: 'config' | 'rate_limited' | 'http' | 'network' | 'timeout' | 'blocked' | 'not_allowed' | 'too_big' | 'not_text' | 'read_recently',
  ) {
    super(message);
    this.name = 'LiveToolError';
  }
}

interface BraveResponse {
  web?: { results?: { title?: string; url?: string; description?: string; age?: string; page_age?: string }[] };
}

/** Brave marks matches with <strong>; snippets are plain text for us. */
function plain(s: string | undefined): string {
  return (s ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
}

export class BraveWebSearch implements WebSearch {
  readonly name = 'brave';
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly o: BraveOptions) {
    if (!o.apiKey) throw new LiveToolError('Web search needs TILLY_BRAVE_API_KEY', false, 'config');
    this.fetchImpl = o.fetchImpl ?? fetch;
  }

  async search(q: { query: string; count: number; country: string }): Promise<Costed<WebResult[]>> {
    const url = new URL(this.o.endpoint ?? 'https://api.search.brave.com/res/v1/web/search');
    url.searchParams.set('q', q.query.slice(0, 400));
    url.searchParams.set('count', String(Math.min(Math.max(q.count, 1), 20)));
    url.searchParams.set('country', q.country.toLowerCase());
    url.searchParams.set('safesearch', 'strict');
    url.searchParams.set('text_decorations', 'false');
    let res: Response;
    try {
      res = await this.fetchImpl(url, {
        headers: { accept: 'application/json', 'x-subscription-token': this.o.apiKey },
        signal: AbortSignal.timeout(this.o.timeoutMs ?? 5_000),
      });
    } catch (e) {
      const timeout = (e as Error).name === 'TimeoutError' || (e as Error).name === 'AbortError';
      throw new LiveToolError(timeout ? 'Web search timed out' : 'Web search could not be reached', true, timeout ? 'timeout' : 'network');
    }
    if (res.status === 429) throw new LiveToolError('Web search is rate limited', true, 'rate_limited');
    if (res.status === 401 || res.status === 403) throw new LiveToolError(`Web search refused the key (HTTP ${res.status})`, false, 'config');
    if (!res.ok) throw new LiveToolError(`Web search failed with HTTP ${res.status}`, res.status >= 500, 'http');
    const body = (await res.json()) as BraveResponse;
    const data: WebResult[] = [];
    for (const r of body.web?.results ?? []) {
      if (!r.url || !/^https?:\/\//i.test(r.url)) continue;
      data.push({ title: plain(r.title).slice(0, 200), url: r.url, snippet: plain(r.description).slice(0, 400), age: r.page_age ?? r.age });
    }
    return { data: data.slice(0, q.count), costUsd: this.o.pricePerCall ?? 0.005 };
  }
}
