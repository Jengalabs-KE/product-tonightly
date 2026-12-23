// The web keeps no votes while offline, so it must not promise to send one later. (The phone does keep them.)
import { expect, it } from "vitest";
import { ERROR_COPY } from "../src/lib/copy";

it("says the vote did not save", () => {
  expect(ERROR_COPY.network.body).toBe("We can't reach the internet. Your vote didn't save. Try again.");
});
