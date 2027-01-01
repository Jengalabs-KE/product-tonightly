import { act, waitFor } from "@testing-library/react";
import { expect } from "vitest";

/**
 * A fetch that knows which of its reads are still out. A screen draws as soon as its main answer is
 * in, while a second one (a venue's name, a count, a profile) may still be on its way, so a picture
 * of the page first waits for `answered()`. An address matching `never` gets no answer and is not
 * waited for: for a picture of a page with that part still loading.
 */
export function watchReads(through: typeof fetch, never?: RegExp) {
  let open = 0;
  const watched = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (never?.test(String(input))) return new Promise<Response>(() => undefined);
    open += 1;
    try {
      const res = await through(input, init);
      // Read the body here, so an answer counts as in only when all of it is.
      const body = await res.text();
      res.text = async () => body;
      res.json = async () => JSON.parse(body) as unknown;
      return res;
    } finally {
      open -= 1;
    }
  }) as typeof fetch;
  /**
   * Until no read is out, and what the last answer drew has not asked for another. The first part looks
   * at the count of reads; the one turn after it looks at nothing, and rests on the order of turns:
   * React queued what follows the last draw first, in the same queue.
   */
  const answered = async () => {
    do {
      await waitFor(() => expect(open).toBe(0));
      await act(() => new Promise<void>((r) => setImmediate(r)));
    } while (open > 0);
  };
  return { fetch: watched, answered };
}
