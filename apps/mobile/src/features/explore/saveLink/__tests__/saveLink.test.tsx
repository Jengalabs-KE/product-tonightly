// Save from a link: the model, the screen's one save call, the deep link, and "never fetched".
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PlaceSearchQuery, SaveTarget } from "@tonightly/contracts";
import { ThemeProvider as KitV2ThemeProvider } from "@tonightly/ui-native/v2";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { safeSystemPath } from "@/src/shell/links";
import { redirectSystemPath } from "@/src/shell/nativeIntent";
import { placeQuery, readPasted, saveBody, sharedText } from "../model";
import { SaveLinkView, type FoundPlace } from "../SaveLinkScreen";

afterEach(() => cleanup());

const PLACE = { id: "11111111-1111-4111-8111-111111111111", name: "Made Up Garden", category: "food", subcategory: "restaurant" } as unknown as FoundPlace;
const LINK = "https://vm.tiktok.com/ZMabc123/";

describe("the model", () => {
  it("reads a paste, drops tracking and keeps the words for the search", () => {
    expect(readPasted("")).toEqual({ kind: "empty" });
    expect(readPasted("Garden spot in Karen https://www.tiktok.com/@made_up/video/1?utm_source=x")).toMatchObject({
      kind: "ready", link: "https://www.tiktok.com/@made_up/video/1", words: "Garden spot in Karen",
    });
    expect(readPasted("https://example.org/x")).toMatchObject({ kind: "error" });
    expect(readPasted("http://tiktok.com/x")).toMatchObject({ kind: "error" });
  });
  it("the search is the going-out search and the save body passes the contract", () => {
    const q = placeQuery("Made Up Garden")!;
    expect(PlaceSearchQuery.safeParse(q).success).toBe(true);
    expect(q).not.toHaveProperty("scope");
    expect(placeQuery("a")).toBeNull();
    expect(SaveTarget.safeParse(saveBody("https://instagram.com/p/abc", PLACE.id)).success).toBe(true);
  });
});

describe("the screen", () => {
  const show = (over: Partial<Parameters<typeof SaveLinkView>[0]> = {}) => {
    const search = vi.fn(async () => [PLACE]);
    const save = vi.fn(async () => undefined);
    render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><KitV2ThemeProvider theme="light"><SaveLinkView initial={sharedText({ text: "Made Up Garden", url: LINK })} search={search} save={save} signedIn onSignIn={vi.fn()} onDone={vi.fn()} {...over} /></KitV2ThemeProvider></SafeAreaProvider>);
    return { search, save };
  };

  it("a shared link and a picked place make one save with the link as a note, and nothing is fetched", async () => {
    const fetchSpy = vi.fn(() => { throw new Error("fetch must not be called"); });
    vi.stubGlobal("fetch", fetchSpy);
    const { search, save } = show();
    await waitFor(() => expect(search).toHaveBeenCalledWith({ q: "Made Up Garden", limit: 10 }));
    fireEvent.click(await screen.findByRole("radio", { name: "Made Up Garden, Restaurant" }));
    fireEvent.click(screen.getByRole("button", { name: "Save to Want to go" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenCalledWith({ placeId: PLACE.id, sourceLink: LINK });
    expect(await screen.findByText("Saved Made Up Garden to Want to go.")).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("does not save until a place is picked", async () => {
    const { save } = show();
    await screen.findByRole("radio", { name: "Made Up Garden, Restaurant" });
    fireEvent.click(screen.getByRole("button", { name: "Save to Want to go" }));
    expect(save).not.toHaveBeenCalled();
  });

  it("refuses another site in plain words and does not search", () => {
    const { search } = show({ initial: "https://example.org/x" });
    expect(screen.getByText("Plansy can read links from TikTok and Instagram only.")).toBeTruthy();
    expect(search).not.toHaveBeenCalled();
  });

  it("a search that did not run says so, not 'No match', and can be tried again", async () => {
    const search = vi.fn<() => Promise<FoundPlace[]>>().mockRejectedValueOnce(new Error("down")).mockResolvedValue([PLACE]);
    show({ search });
    expect(await screen.findByText("The search didn't work.")).toBeTruthy();
    expect(screen.queryByText("No match. Try the name of the place.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("radio", { name: "Made Up Garden, Restaurant" })).toBeTruthy();
    expect(screen.queryByText("The search didn't work.")).toBeNull();
    expect(search).toHaveBeenCalledTimes(2);
  });

  it("signed out asks for sign-in and has no save button", () => {
    const onSignIn = vi.fn();
    show({ signedIn: false, onSignIn });
    expect(screen.queryByRole("button", { name: "Save to Want to go" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(onSignIn).toHaveBeenCalled();
  });
});

describe("the small findings of the walk", () => {
  const show = (over: Partial<Parameters<typeof SaveLinkView>[0]> = {}) => {
    const search = vi.fn(async () => [PLACE]);
    const onDone = vi.fn();
    render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><KitV2ThemeProvider theme="light"><SaveLinkView initial={LINK} search={search} save={vi.fn(async () => undefined)} signedIn onSignIn={vi.fn()} onDone={onDone} {...over} /></KitV2ThemeProvider></SafeAreaProvider>);
    return { search, onDone };
  };

  it.each(["https://instagram.com", "https://www.instagram.com/", "https://www.tiktok.com/?lang=en"])("a site's own address is not a post: %s (m8)", (bare) => {
    expect(readPasted(bare)).toEqual({ kind: "error", message: "Paste the link of a post." });
    const { search } = show({ initial: bare });
    expect(screen.getByText("Paste the link of a post.")).toBeTruthy();
    expect(screen.queryByTestId("save-link-search")).toBeNull();
    expect(search).not.toHaveBeenCalled();
  });

  it("the saved line names the place (m9)", async () => {
    show({ initial: `Made Up Garden ${LINK}` });
    fireEvent.click(await screen.findByRole("radio", { name: "Made Up Garden, Restaurant" }));
    fireEvent.click(screen.getByRole("button", { name: "Save to Want to go" }));
    expect(await screen.findByText("Saved Made Up Garden to Want to go.")).toBeTruthy();
  });

  it("two places with one name are told apart by a plain kind and the area (m10)", async () => {
    const place = (n: string, areaId: string | null) => ({ ...PLACE, id: n, name: "Twin Test Place", category: "drinks", subcategory: "wine-bar", areaId });
    show({
      initial: `Twin ${LINK}`,
      search: async () => [place("a", "k"), place("b", "w"), place("c", null)] as unknown as FoundPlace[],
      areaNames: { k: "Karen", w: "Westlands" },
    });
    expect(await screen.findByRole("radio", { name: "Twin Test Place, Wine bar, Karen" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Twin Test Place, Wine bar, Westlands" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Twin Test Place, Wine bar" })).toBeTruthy();
    expect(screen.getByText("Wine bar · Karen")).toBeTruthy();
    expect(screen.queryByText("wine-bar")).toBeNull();
  });

  it("has a Back button, before and after saving (m11)", async () => {
    const { onDone } = show({ initial: `Made Up Garden ${LINK}` });
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(onDone).toHaveBeenCalledTimes(1);
    fireEvent.click(await screen.findByRole("radio", { name: "Made Up Garden, Restaurant" }));
    fireEvent.click(screen.getByRole("button", { name: "Save to Want to go" }));
    await screen.findByText("Saved Made Up Garden to Want to go.");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(onDone).toHaveBeenCalledTimes(2);
  });
});

describe("the deep link", () => {
  it("opens Save from a link with a clean link only", () => {
    const enc = encodeURIComponent("https://www.instagram.com/reel/abc/?igsh=zzz");
    expect(safeSystemPath(`tonightly://save-link?url=${enc}`)).toBe(`/save-link?url=${encodeURIComponent("https://www.instagram.com/reel/abc/")}`);
    expect(redirectSystemPath({ path: `/save-link?url=${enc}&text=Garden%20bar`, initial: false })).toBe(`/save-link?url=${encodeURIComponent("https://www.instagram.com/reel/abc/")}&text=Garden%20bar`);
  });
  it("an unsafe link opens an empty paste box, never the link", () => {
    for (const bad of ["https://example.org/x", "javascript:alert(1)", "http://tiktok.com/x", ""]) {
      expect(safeSystemPath(`tonightly://save-link?url=${encodeURIComponent(bad)}`)).toBe("/save-link");
    }
  });
});
