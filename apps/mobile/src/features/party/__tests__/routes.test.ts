import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { pathFromLink, safeSystemPath } from "../../../shell/links";

const ID = "3f2b8c1e-5d4a-4e6b-9c7d-1a2b3c4d5e6f";
const app = resolve(__dirname, "../../../../app");

describe("party routes are reachable (PW)", () => {
  const files: Array<[string, string]> = [
    ["party/new.tsx", "NewPartyScreen"],
    ["party/[planId].tsx", "PartyScreen"],
    ["parties.tsx", "PartiesScreen"],
  ];
  for (const [f, screen] of files) {
    it(`app/${f} opens ${screen}`, () => {
      expect(existsSync(resolve(app, f))).toBe(true);
      expect(readFileSync(resolve(app, f), "utf8")).toContain(`${screen} as default`);
    });
  }

  it("the Plan tab links to Host a party and Your parties", () => {
    const tab = readFileSync(resolve(app, "(tabs)/plans.tsx"), "utf8");
    expect(tab).toContain('"/party/new"');
    expect(tab).toContain('"/parties"');
  });

  it("deep links reach /party/new, /party/<id> and /parties", () => {
    expect(pathFromLink("tonightly://party/new")).toBe("/party/new");
    expect(pathFromLink(`tonightly://party/${ID.toUpperCase()}`)).toBe(`/party/${ID}`);
    expect(pathFromLink("/parties")).toBe("/parties");
    expect(safeSystemPath(`tonightly://party/${ID}`)).toBe(`/party/${ID}`);
    expect(pathFromLink("tonightly://party/not-an-id")).toBeNull();
    expect(pathFromLink(`tonightly://party/${ID}/admin`)).toBeNull();
  });
});
