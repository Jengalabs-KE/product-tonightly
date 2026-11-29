import { test as base, expect } from "@playwright/test";
import { buildWorld, type UserRow, type World } from "@tonightly/fixtures";

/**
 * The shared Playwright test: every spec gets the fixture world and a way
 * to look people up by their fixture key. Sign-in and the fake providers'
 * test hooks plug in here once the API (B09) exposes them in test mode.
 */
interface Fixtures {
  world: World;
  person: (key: string) => UserRow;
  /** Throttle the page to a slow 3G-like network (guest page budget). Chromium only. */
  slowNetwork: () => Promise<void>;
}

let cached: World | undefined;

export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern
  world: async ({}, use) => {
    cached ??= buildWorld();
    await use(cached);
  },
  person: async ({ world }, use) => {
    await use((key: string) => {
      const u = world.tables.users.find((x) => x.fixture_key === `person:${key}`);
      if (!u) throw new Error(`no fixture person ${key}`);
      return u;
    });
  },
  slowNetwork: async ({ page }, use) => {
    await use(async () => {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: (400 * 1024) / 8, uploadThroughput: (400 * 1024) / 8 });
    });
  },
});

export { expect };
