// A reload in the middle of a claim: the choices are still there.
import { act } from "react";
import { VENUE_TERMS } from "@tonightly/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { calls, PLACE, session, world } from "./claim";
import { button, click, mount, render, type, until } from "./dom";

const { ClaimFlow } = await import("../_components/claim/ClaimFlow");
const text = () => document.body.textContent ?? "";
const picked = () => document.querySelector('[role="radio"][aria-checked="true"]')?.textContent;
const box = () => document.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
const link = () => document.querySelector<HTMLInputElement>('input[type="url"]')!;

// The claim flow as it runs once the venue terms are final.
VENUE_TERMS.final = true;

let page: Awaited<ReturnType<typeof mount>>;
async function open() {
  page = await mount(<ClaimFlow place={PLACE} />);
  await until(() => text().includes("Yes, it's mine"), "the start");
  await click(button("Yes, it's mine"));
}
async function reload(place = PLACE) {
  await page.unmount();
  page = await render(<ClaimFlow place={place} />);
  await until(() => !text().includes("Checking your claims"), "the claims");
}

describe("a reload in the middle of a claim", () => {
  beforeEach(() => { world.claims = []; calls.length = 0; session.mockOn = false; });

  it("keeps the step and the choices on the method step", async () => {
    await open();
    await click([...document.querySelectorAll('[role="radio"]')][1]!);
    await type(link(), "https://saffron.example/about");
    await click(button("Manager"));
    await reload();
    expect(text()).toContain("How will you prove it");
    expect(picked()).toContain("A link from your website");
    expect(link().value).toBe("https://saffron.example/about");
    expect(button("Manager").getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps the accepted terms and the opt-in question, and sends the claim with the choices", async () => {
    await open();
    await click(button("Manager"));
    await click(button("Next"));
    await click(box());
    await reload();
    expect(text()).toContain("Three promises first");
    expect(box().checked).toBe(true);
    await click(button("Next"));
    await reload();
    await click(button("No, not now"));
    expect(calls.filter((c) => c.name === "startVenueClaim").at(-1)!.req).toMatchObject({ body: { method: "code", role: "manager", whatsappBookings: false } });
  });

  it("forgets them once the claim is sent", async () => {
    await open();
    await click(button("Next"));
    await click(box());
    await click(button("Next"));
    await click(button("No, not now"));
    expect(sessionStorage.length).toBe(0);
    await reload();
    expect(text()).toContain("Send the code from the venue");
  });

  it("keeps one person's choices from another, and terms accepted for an older version are asked again", async () => {
    await open();
    await click(button("Next"));
    await click(box());
    const key = sessionStorage.key(0)!;
    expect(key).toContain("u1");
    expect(key).toContain("p1");
    sessionStorage.setItem(key, JSON.stringify({ ...JSON.parse(sessionStorage.getItem(key)!), termsVersion: "old" }));
    await reload();
    expect(box().checked).toBe(false);
  });

  it.each(["the terms", "the opt-in question"])("on %s, with the number taken off the listing meanwhile: asks how to prove it again", async (step) => {
    await open();
    await click(button("Next"));
    await click(box());
    if (step === "the opt-in question") await click(button("Next"));
    await reload({ ...PLACE, whatsapp: null });
    expect(text()).toContain("How will you prove it");
    expect(picked()).toContain("A link from your website");
    await click(button("Next"));
    expect(text()).toContain("Paste the full link");
    expect(calls.some((c) => c.name === "startVenueClaim")).toBe(false);
  });

  it("never lands on the terms with a claim by link and no link", async () => {
    await open();
    await click([...document.querySelectorAll('[role="radio"]')][1]!);
    await type(link(), "https://saffron.example/about");
    await click(button("Next"));
    await reload();
    expect(text()).toContain("Three promises first");
    const key = sessionStorage.key(0)!;
    sessionStorage.setItem(key, JSON.stringify({ ...JSON.parse(sessionStorage.getItem(key)!), siteLink: "" }));
    await reload();
    expect(text()).toContain("How will you prove it");
  });

  it("a claim by documents goes back to choose the files again", async () => {
    session.mockOn = true;
    await open();
    await click([...document.querySelectorAll('[role="radio"]')][2]!);
    const files = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(files, "files", { value: [new File(["made up"], "permit.pdf", { type: "application/pdf" })], configurable: true });
    await act(async () => { files.dispatchEvent(new window.Event("change", { bubbles: true })); });
    await click(button("Next"));
    expect(text()).toContain("Three promises first");
    await reload();
    expect(text()).toContain("How will you prove it");
    expect(picked()).toContain("Documents");
    expect(text()).not.toContain("permit.pdf");
  });
});
