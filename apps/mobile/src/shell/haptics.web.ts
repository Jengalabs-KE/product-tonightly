import type { HapticsEngine } from "@tonightly/ui-native/v2";

/** Browsers stay quiet: iPhone browsers have no haptics, and the web app does not vibrate. */
export const playHaptic: HapticsEngine = () => undefined;
