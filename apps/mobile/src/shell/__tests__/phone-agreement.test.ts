/**
 * One phone reader (plan/17 T49): sign-in (api), contact hashing and the M-Pesa fields (phone and web)
 * give the same value for the same typing. Only reserved fixture numbers and all-zero subscriber digits.
 */
import { describe, expect, it } from "vitest";
import { toE164 as apiToE164 } from "../../../../api/src/lib/phone";
import { normalisePhone as webNormalise } from "../../../../web/app/(consumer)/night/_night/split";
import { toE164 as contactsToE164 } from "../../features/plan/logic/contacts";
import { normalisePhone as phoneNormalise } from "../phone";

const CASES: Array<[string, string]> = [
  ["0000 100 002", "+254000100002"],
  ["000100002", "+254000100002"],
  ["254000100002", "+254000100002"],
  ["+254 000-100-002", "+254000100002"],
  ["+2540000100002", "+254000100002"],
  ["00254 000 100 002", "+254000100002"],
  ["0118 000 000", "+254118000000"],
  ["0140 000 000", "+254140000000"],
  ["0182000000", "+254182000000"],
  ["+44 20 7946 0000", "+442079460000"],
];

describe("the four callers agree", () => {
  it.each(CASES)("%s", (typed, want) => {
    expect(apiToE164(typed)).toBe(want);
    expect(phoneNormalise(typed)).toBe(want);
    expect(contactsToE164(typed)).toBe(want);
    expect(webNormalise(typed)).toBe(want);
  });

  const PASTED: Array<[string, string]> = [
    ["no-break space", "0000 100 002"],
    ["narrow no-break space", "+254 000 100 002"],
    ["tab", "0000\t100\t002"],
    ["direction marks", "‪+254 000 100 002‬"],
    ["left-to-right mark", "‎+254 000 100 002"],
    ["zero-width space", "0000​100​002"],
    ["full-width digits", "００００１００００２"],
  ];
  it.each(PASTED)("pasted: %s", (_name, typed) => {
    expect(apiToE164(typed)).toBe("+254000100002");
    expect(phoneNormalise(typed)).toBe("+254000100002");
    expect(contactsToE164(typed)).toBe("+254000100002");
    expect(webNormalise(typed)).toBe("+254000100002");
  });

  it("a pasted number with a marked + is not told to add a country code", () => {
    expect(() => apiToE164("‪+12‬")).toThrow(/doesn't look right/);
    expect(() => apiToE164("‪5123‬")).toThrow(/country code/);
  });

  it("all read 0067712345 the same", () => {
    expect(apiToE164("0067712345")).toBe("+67712345");
    expect(phoneNormalise("0067712345")).toBe("+67712345");
    expect(contactsToE164("0067712345")).toBe("+67712345");
    expect(webNormalise("0067712345")).toBe("+67712345");
  });

  it("all refuse the same bad input", () => {
    for (const bad of ["hello", "0712abc678", "00001", "0000 100 002 9", "+12", "254712345"]) {
      expect(() => apiToE164(bad), bad).toThrow();
      expect(phoneNormalise(bad), bad).toBeNull();
      expect(contactsToE164(bad), bad).toBeNull();
      expect(webNormalise(bad), bad).toBeNull();
    }
  });

  it("sign-in says which fault it is", () => {
    expect(() => apiToE164("5123")).toThrow(/country code/);
    expect(() => apiToE164("0000 100 002 9")).toThrow(/doesn't look right/);
  });
});
