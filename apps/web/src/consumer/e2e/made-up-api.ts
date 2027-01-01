// Answers the API calls of one page from an in-memory plan, so a spec can stand at any moment of a night without a
// server's clock or a database. Made-up people and places only.
import type { Page } from "@playwright/test";
import { ApiCallError, routes, type RouteName } from "@tonightly/contracts";

export type Answers = (name: RouteName, req: { params?: Record<string, string>; body?: unknown }) => Promise<unknown>;

const NAMES = (Object.keys(routes) as RouteName[]).map((name) => ({
  name, method: routes[name].method as string,
  keys: [...routes[name].path.matchAll(/:(\w+)/g)].map((m) => m[1]!),
  at: new RegExp(`^${routes[name].path.replace(/:\w+/g, "([^/]+)")}$`),
  fixed: routes[name].path.replace(/:\w+/g, "").length,
})).sort((a, b) => b.fixed - a.fixed);

/** Signs `userId` in, sets the page's clock to `now`, and answers every call to the API. What `answers` does not know is "unavailable". */
export async function madeUpApi(page: Page, o: { api: string; userId: string; now: number; answers: Answers }): Promise<void> {
  await page.clock.setFixedTime(o.now);
  const far = new Date(o.now + 30 * 24 * 3600_000).toISOString();
  await page.addInitScript((s) => localStorage.setItem("tn.session.v1", s), JSON.stringify({ accessToken: "made-up", refreshToken: "made-up", expiresAt: far, sessionEndsAt: far, user: { id: o.userId, kind: "member", firstName: "Amani" } }));
  await page.route((u) => u.origin === new URL(o.api).origin, async (route) => {
    const req = route.request();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const path = new URL(req.url()).pathname;
    const r = NAMES.find((x) => x.method === req.method() && x.at.test(path));
    try {
      if (!r) throw new ApiCallError(503, "unavailable", "Not here.");
      const found = r.at.exec(path)!;
      const body: unknown = req.postData() ? req.postDataJSON() : undefined;
      const json = await o.answers(r.name, { params: Object.fromEntries(r.keys.map((k, i) => [k, found[i + 1]!])), body });
      await route.fulfill({ status: 200, headers, json });
    } catch (e) {
      const err = e instanceof ApiCallError ? e : new ApiCallError(503, "unavailable", "Not here.");
      await route.fulfill({ status: err.status, headers, json: { error: { code: err.code, message: err.message } } }).catch(() => undefined); // the page may be gone
    }
  });
}
