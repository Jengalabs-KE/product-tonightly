// Tilly sheet, pui05 review #6: closing marks are not part of an address.
import { describe, expect, it } from "vitest";
import { findWebLink } from "../src/v2/tilly";

const A = "https://lanternhouse.example/menu";

describe("#6 closing marks are not part of an address", () => {
  it("cuts closing brackets, quotes, an ellipsis and 's", () => {
    for (const tail of ["]", ">", "}", "”", "’", "»", "…", "'s", "’s", "…)", "”.", "]."]) expect(findWebLink(`see ${A}${tail}`), tail).toBe(A);
  });

  it("keeps brackets that are opened inside the address, and cuts the one around it", () => {
    const wiki = "https://en.wikipedia.example/wiki/Jazz_(band)";
    expect(findWebLink(`(see ${wiki})`)).toBe(wiki);
    expect(findWebLink("https://a.example/x?f[0]=1&g={2}")).toBe("https://a.example/x?f[0]=1&g={2}");
    expect(findWebLink("https://[2001:db8::1]/a")).toBe("https://[2001:db8::1]/a");
  });

  it("a mark with no host behind the scheme is not an address", () => {
    for (const none of ["https://-", "https://@", "https://_", "https://)"]) expect(findWebLink(none), none).toBeNull();
  });
});
