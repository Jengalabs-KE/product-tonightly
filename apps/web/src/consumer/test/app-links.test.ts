import { describe, expect, it } from "vitest";
import { androidAppLinks, appleAppLinks, appLinkFile } from "../lib/appLinks";

/** plan/25: the files that let the phone open a plan's link in the app. Nothing is claimed until the ids are set. */
describe("app links", () => {
  it("answers 404 while the ids are not set, or are not ids", () => {
    for (const env of [{}, { PLANSY_APPLE_APP_ID: "nope", PLANSY_ANDROID_CERT_SHA256: "nope" }]) {
      expect(appLinkFile(appleAppLinks(env)).status).toBe(404);
      expect(appLinkFile(androidAppLinks(env)).status).toBe(404);
    }
  });
  it("claims plan links alone", async () => {
    const apple = appLinkFile(appleAppLinks({ PLANSY_APPLE_APP_ID: "ABCDE12345.app.example.made.up" }));
    expect([apple.status, apple.headers.get("content-type")]).toEqual([200, expect.stringContaining("application/json")]);
    expect(JSON.stringify(await apple.json())).toContain("/p/*");
    const print = Array.from({ length: 32 }, () => "AB").join(":");
    const android = appLinkFile(androidAppLinks({ PLANSY_ANDROID_CERT_SHA256: print }));
    expect(android.status).toBe(200);
    expect(JSON.stringify(await android.json())).toContain(print);
  });
});
