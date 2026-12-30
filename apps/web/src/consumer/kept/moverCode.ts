/** The code that moves kept plans into an account. It comes with the API client (../lib/lazy-client.ts), so it is
 * mostly here already when it is asked for, and it is not in a page's first load. */
export const moverCode = () => import("../lib/real-client").then((m) => m.moveKeptPlans);
