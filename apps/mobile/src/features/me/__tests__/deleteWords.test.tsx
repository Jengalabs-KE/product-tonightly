/** pxdel: what the delete screens promise is what private.delete_account and the plan hand-over do. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsPageView as SettingsScreen } from "../../settings";
import { b17Harness } from "./harness";

vi.mock("expo-file-system/legacy", () => ({ cacheDirectory: "file:///cache/", deleteAsync: vi.fn(async () => undefined) }));
vi.mock("expo-linking", () => ({ openURL: vi.fn(async () => true) }));
vi.setConfig({ testTimeout: 20_000 });

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const PARTY = "A party you host that others have joined or answered stays for them. If it is still to come, it is called off when your account is deleted. Guests with the app get a notice, unless they turned notices off. It can come later or show only in Activity. Tell the others yourself before then. Your answer to a party, with your first name, stays on its guest list until your account is deleted.";
const CALLED_OFF = "If none of the others can take it over, it is called off when your account is deleted.";
const TYPED = "Things you typed for others, such as a note on a suggestion or a friend's name, can stay in their plans.";
const KEPT = "We also keep some records, such as booking and payment records, proof of your consents, and reports of abuse.";

const words = () => document.body.textContent ?? "";

async function open() {
  const h = await b17Harness();
  render(h.wrap(<SettingsScreen page="delete" />));
  await screen.findByTestId("delete-start");
}

async function ask() {
  await open();
  fireEvent.click(screen.getByTestId("delete-start"));
  fireEvent.change(await screen.findByTestId("delete-word"), { target: { value: "DELETE" } });
  fireEvent.click(screen.getByTestId("delete-confirm"));
  await screen.findByTestId("account-deletion-pending");
}

describe("delete my account, in words", () => {
  it("says which shared plans are called off, and what stays", async () => {
    await open();
    for (const w of [CALLED_OFF, TYPED, KEPT]) expect(words()).toContain(w);
    expect(words()).not.toContain("We keep only what the law needs");
    expect(words()).not.toMatch(/\bpart(y|ies)\b/i);
  });

  it("with parties on, says the party you host stays, called off", async () => {
    vi.stubEnv("EXPO_PUBLIC_PARTIES", "on");
    await open();
    expect(words()).toContain(PARTY);
  });

  it("while the account waits to be deleted, promises no more than that", async () => {
    await ask();
    for (const w of [TYPED, KEPT]) expect(words()).toContain(w);
    expect(words()).not.toContain("We keep only what the law needs");
  });
});

it.each([["a server error", (x: ReturnType<Awaited<ReturnType<typeof b17Harness>>["hold"]>) => x.refuse(500)], ["a page that names itself", (x: ReturnType<Awaited<ReturnType<typeof b17Harness>>["hold"]>) => x.refuse(500, "We couldn't load this.")]])("when the page can't load, it does not call votes and plans safe: they go with the account (%s)", async (_n, fail) => {
  const h = await b17Harness();
  const held = h.hold("GET /me/account-deletion");
  render(h.wrap(<SettingsScreen page="delete" />));
  fail(held);
  await screen.findByText("Try again");
  expect(words()).not.toMatch(/safe/i);
});
