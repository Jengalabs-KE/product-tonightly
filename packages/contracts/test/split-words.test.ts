import { describe, expect, it } from "vitest";
import { guestsLeftOut, handCountLeftOut } from "../src/split-words";

const person = (id: string, state: string, over: object = {}) => ({ id, name: id, state, organiser: false, me: false, ...over });
const card = (count: number, setByHand: boolean) => ({
  people: [person("Amani", "in", { organiser: true }), person("Wanjiru", "in", { me: true }), person("Otieno", "maybe")],
  coming: { count, guests: ["Akinyi"], setByHand },
});

describe("who is missing from a bill split", () => {
  it("a head count set by hand counts the people picked now, whatever they answered", () => {
    const left = (picked: string[]) => guestsLeftOut(card(5, true), "Wanjiru", picked);
    expect(left(["Wanjiru", "Amani"])).toMatch(/^Guest Akinyi and 2 more people aren't in this split\. The head count was set to 5 by hand\. /);
    expect(left(["Wanjiru", "Amani", "Otieno"])).toMatch(/^Guest Akinyi and 1 more person aren't in this split\. /);
    expect(left(["Wanjiru"])).toMatch(/^Guest Akinyi and 3 more people aren't in this split\. /);
  });
  it("the plan's own count is of people who said yes, so picking someone who said maybe hides nobody", () => {
    const left = (picked: string[]) => guestsLeftOut(card(4, false), "Wanjiru", picked);
    expect(left(["Wanjiru", "Amani"])).toMatch(/^Guest Akinyi and 1 more person aren't in this split\. Take/);
    expect(left(["Wanjiru", "Amani", "Otieno"])).toBe(left(["Wanjiru", "Amani"]));
  });
  it("the calculator says nothing once everyone in the head count is picked", () => {
    expect(handCountLeftOut(3, 2)).toMatch(/^1 more person isn't in this split\. /);
    expect(handCountLeftOut(3, 3)).toBeNull();
    expect(handCountLeftOut(3, 4)).toBeNull();
  });
});
