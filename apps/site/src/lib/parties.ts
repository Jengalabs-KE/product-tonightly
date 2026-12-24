/**
 * PARTIES: "on" or "off", the same setting as the API and the web app (packages/contracts/src/parties-switch.ts;
 * this site has no workspace packages, so the one line is repeated). Off, no page speaks of parties you can
 * host or join. Read when the site is built.
 */
export const partiesOn = (env: Record<string, string | undefined>): boolean => (env.PARTIES ?? '').trim() === 'on';
