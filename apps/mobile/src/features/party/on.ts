import { partiesOn } from "@tonightly/contracts";

/**
 * Are parties in this build? The one setting is PARTIES (packages/contracts/src/parties-switch.ts); a phone
 * build can only carry names that start with EXPO_PUBLIC_, so here it is EXPO_PUBLIC_PARTIES. Read as a
 * literal `process.env.X` so the bundler can inline it.
 */
export const partiesInApp = (): boolean => partiesOn({ PARTIES: process.env.EXPO_PUBLIC_PARTIES });
