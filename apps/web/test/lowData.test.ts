/** Web low-data switch (T50): the choice wins, save-data applies only with no choice, off by default. */
import { describe, expect, it } from "vitest";
import { LOW_DATA_KEY, LOW_DATA_SCRIPT, parseChoice, readChoice, showListPhoto, resolveLowData, saveDataSignal, writeChoice } from "@/src/consumer/lib/lowData";

const store = () => {
  const d: Record<string, string> = {};
  return { d, getItem: (k: string) => d[k] ?? null, setItem: (k: string, v: string) => void (d[k] = v), removeItem: (k: string) => void delete d[k] };
};

describe("low-data switch", () => {
  it("is off by default", () => expect(resolveLowData(null, false)).toBe(false));
  it("the browser's save-data signal turns it on only when the person has not chosen", () => {
    expect(resolveLowData(null, true)).toBe(true);
    expect(resolveLowData("off", true)).toBe(false);
    expect(resolveLowData("on", false)).toBe(true);
  });
  it("survives a reload and needs no account: the choice is read back from saved text", () => {
    const s = store();
    writeChoice("on", s);
    expect(s.d[LOW_DATA_KEY]).toBe("on");
    expect(readChoice(s)).toBe("on");
    writeChoice("off", s);
    expect(readChoice(s)).toBe("off");
    writeChoice(null, s);
    expect(readChoice(s)).toBeNull();
  });
  it("ignores anything else that is saved", () => {
    expect(parseChoice("1")).toBeNull();
    expect(parseChoice(undefined)).toBeNull();
  });
  it("reads the save-data signal", () => {
    expect(saveDataSignal({ connection: { saveData: true } })).toBe(true);
    expect(saveDataSignal({ connection: {} })).toBe(false);
    expect(saveDataSignal(undefined)).toBe(false);
  });
  it("the head script follows the same rule", () => {
    const run = (saved: string | null, saveData: boolean) => {
      const html = { dataset: {} as Record<string, string> };
      const ls = { getItem: () => saved };
      new Function("localStorage", "navigator", "document", LOW_DATA_SCRIPT.replace("document.documentElement", "document.documentElement"))(ls, { connection: { saveData } }, { documentElement: html });
      return html.dataset.lowData === "on";
    };
    expect(run(null, false)).toBe(false);
    expect(run(null, true)).toBe(true);
    expect(run("off", true)).toBe(false);
    expect(run("on", false)).toBe(true);
  });

  it("lists request no photo with low data on; an opened item (not a list) is not held back", () => {
    expect(showListPhoto("/places/x/photos/y?size=card", false, false)).toBe(true);
    expect(showListPhoto("/places/x/photos/y?size=card", true, false)).toBe(false);
    // The place page does not use the list rule: its photo is the opened item.
  });
  it("a missing, failed or refused (too heavy) photo shows the art stand-in", () => {
    expect(showListPhoto(null, false, false)).toBe(false);
    expect(showListPhoto("/p.jpg", false, true)).toBe(false);
  });
});
