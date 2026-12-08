import { describe, expect, it } from "vitest";
import { formatPhone, normalisePhone } from "../src";

// Only reserved fixture numbers (+254 000 ...) or numbers whose subscriber digits are all zeros.
// No number here can belong to a person.

describe("normalisePhone: Kenyan forms give one E.164 value", () => {
  const FIXTURE = "+254000100002";

  it("reads 07, 01, bare, 254, +254 and 00 forms of the same number", () => {
    const forms = ["0000 100 002", "0000100002", "000100002", "254000100002", "+254000100002", "+254 000-100-002", "(0000) 100 002", "00254 000 100 002", "0000.100.002", "+254 (000) 100 002"];
    for (const f of forms) expect(normalisePhone(f), f).toBe(FIXTURE);
  });

  it("reads 07 and 01 numbers in every form", () => {
    for (const national of ["712000000", "112000000"]) {
      for (const f of [`0${national}`, national, `254${national}`, `+254${national}`, `00254${national}`, `+254 0${national}`, `2540${national}`]) {
        expect(normalisePhone(f), f).toBe(`+254${national}`);
      }
    }
  });

  it("reads every new Safaricom prefix without a list of prefixes", () => {
    const prefixes = ["0118", "0119", "0140", "0141", "0142", "0143", "0180", "0181", "0182", "0700", "0710", "0110", "0100"];
    for (const p of prefixes) {
      const want = `+254${p.slice(1)}000000`;
      expect(normalisePhone(`${p}000000`), p).toBe(want);
      expect(normalisePhone(`${p.slice(1)}000000`), p).toBe(want);
      expect(normalisePhone(`+254${p.slice(1)}000000`), p).toBe(want);
      expect(normalisePhone(`254${p.slice(1)}000000`), p).toBe(want);
      expect(normalisePhone(`0 ${p.slice(1, 4)} 000 000`), p).toBe(want);
    }
  });

  it("does not turn an extra 0 after the country code into a wrong number", () => {
    expect(normalisePhone("+2540000100002")).toBe(FIXTURE);
    expect(normalisePhone("2540000100002")).toBe(FIXTURE);
    expect(normalisePhone("+254 0712 000 000")).toBe("+254712000000");
    expect(normalisePhone("+25400000100002")).toBeNull();
  });

  it("keeps other countries as typed with + or 00", () => {
    expect(normalisePhone("+44 20 7946 0000")).toBe("+442079460000");
    expect(normalisePhone("0044 20 7946 0000")).toBe("+442079460000");
    expect(normalisePhone("+1 (000) 000-0000")).toBe("+10000000000");
  });

  it("gives one answer however the spaces and marks sit", () => {
    expect(normalisePhone("  +254-000-100-002 ")).toBe(FIXTURE);
    expect(normalisePhone("+254.000.100.002")).toBe(FIXTURE);
  });
});

describe("normalisePhone: what is not a number gives null", () => {
  it("refuses letters and stray marks", () => {
    for (const bad of ["", "   ", "hello", "0712abc678", "call 0000100002", "0000;100002", "+", "0000+100002", "++254000100002", "0000-100-002x"]) {
      expect(normalisePhone(bad), bad).toBeNull();
    }
  });

  it("refuses too short", () => {
    for (const bad of ["00001", "12345", "0712", "+12", "+254 712", "+2540001", "7123456", "000100"]) expect(normalisePhone(bad), bad).toBeNull();
  });

  it("refuses too long", () => {
    for (const bad of ["0000 100 002 9", "+2540001000029999", "000010000200", "254000100002999", "+1234567890123456", "0000000000000000"]) {
      expect(normalisePhone(bad), bad).toBeNull();
    }
  });

  it("refuses a bare nine digits that is not a 7 or 1 number", () => {
    // "254712345" (a cut-off 254 number) must never become +254254712345.
    for (const bad of ["254712345", "212345678", "812345678", "912345678", "512345678"]) expect(normalisePhone(bad), bad).toBeNull();
  });
});

describe("normalisePhone: a pasted number reads like the plain one", () => {
  const FIXTURE = "+254000100002";
  const PASTED: Array<[string, string]> = [
    ["no-break space U+00A0", "0000 100 002"],
    ["narrow no-break space U+202F", "+254 000 100 002"],
    ["tab", "0000\t100\t002"],
    ["newline inside", "0000\n100 002"],
    ["direction marks U+202A / U+202C", "‪+254 000 100 002‬"],
    ["left-to-right mark U+200E", "‎+254 000 100 002"],
    ["zero-width space U+200B", "0000​100​002"],
    ["full-width digits", "００００１００００２"],
    ["full-width plus and digits", "＋２５４０００１００００２"],
    ["ideographic space U+3000", "0000　100　002"],
  ];
  it.each(PASTED)("%s", (_name, typed) => {
    expect(normalisePhone(typed)).toBe(FIXTURE);
  });

  it("still refuses letters and two numbers in one field, however they are separated", () => {
    for (const bad of ["0000​1x0002", "0000100002\t0000100002", "0000100002\n0000100002", "0000100002 0000100002", "call 0000100002"]) {
      expect(normalisePhone(bad), bad).toBeNull();
    }
  });
});

describe("normalisePhone: 00 then a country code", () => {
  it("reads a 10-digit 00 input as an international number, not a Kenyan one", () => {
    expect(normalisePhone("0067712345")).toBe("+67712345");
    expect(normalisePhone("0067 712 345")).toBe("+67712345");
  });
  it("keeps the reserved 0000 fixture range Kenyan", () => {
    expect(normalisePhone("0000100002")).toBe("+254000100002");
  });
});

describe("formatPhone", () => {
  it("shows a number back in groups", () => {
    expect(formatPhone("+254000100002")).toBe("+254 000 100 002");
    expect(formatPhone("+4400000000")).toBe("+4400000000");
  });
});
