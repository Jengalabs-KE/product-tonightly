/**
 * What the Tilly sheet does with a pasted link and a photo (UI plan 2.4, screens T8 to T10).
 * The sheet hands its two events here and draws the cards this returns among Tilly's turns. A card is made only
 * by the person's own paste or tap: nothing is read, fetched or sent before that.
 */
import { ApiCallError, type Client } from "@tonightly/contracts";
import { Notice, Text } from "@tonightly/ui-native/v2";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { hasRoute } from "@/src/shell/api";
import { useApi } from "@/src/shell/Shell";
import { isStoreBuild } from "@/src/shell/storeBuild";
import { openLink } from "../../components/actions";
import world from "../../fixture/world.json";
import { uuid } from "../../model/ids";
import type { World } from "../../model/fixtureTilly";
import { pickPoster } from "../../poster/pick";
import type { PickedImage, PickResult } from "../../poster/pick.types";
import { fixturePosters, livePosters, type PosterPort } from "../../poster/posterPort";
import { LINK_WORDS, LinkCard } from "./LinkCard";
import { PosterCard, PosterSignIn } from "./PosterCard";
import { closedLinkReader, fixtureLinkReader, hostLabel, linksIn, wordsWithoutLinks, type LinkReader } from "./links";

/** The lines for a photo that cannot be used (the poster flow's own words). */
export const PHOTO_WORDS = {
  wrongType: "We can't read that kind of photo yet. Choose a JPEG or PNG, or take a screenshot of the poster.",
  tooBig: "That photo is over 5 MB. Choose a smaller one.",
  noPicker: "Choosing photos isn't switched on in this version yet.",
} as const;

type Extra =
  | { id: string; at: number; kind: "link"; url: string }
  | { id: string; at: number; kind: "poster"; image: PickedImage }
  | { id: string; at: number; kind: "sign-in" }
  | { id: string; at: number; kind: "note"; text: string };

type NewExtra = { kind: "link"; url: string } | { kind: "poster"; image: PickedImage } | { kind: "sign-in" } | { kind: "note"; text: string };

export type LinksAndPostersOptions = {
  signedIn: boolean;
  /** Offline: a paste or a tap does nothing, as an Ask does nothing. */
  offline: boolean;
  onSignIn: () => void;
  /** How many of Tilly's turns are in the sheet now, so a card sits where it was made. */
  turns: number;
  /** For tests and the shot script. Left out, the app's own: the fixture reader in fixture mode, a closed one otherwise. */
  reader?: LinkReader;
  /** For tests. Left out, the app's own port. Null: nothing reads images. */
  posters?: PosterPort | null;
  pick?: () => Promise<PickResult>;
  open?: (url: string) => void;
  now?: () => number;
};

export type LinksAndPosters = {
  /** The kit's `onPasteLink`. True when the address has its card (made now or before); false offline. */
  onPasteLink: (url: string) => boolean;
  /** The kit's `onPhoto`, and the "Send a screenshot" button. */
  onPhoto: () => void;
  /** What is left to ask Tilly once links have their own cards; null when nothing is. */
  askText: (text: string) => string | null;
  /** The composer's text once `url` has its card: emptied when only addresses with a card were in it (so the next paste arrives whole), else as it was. */
  fieldAfterPaste: (text: string, url: string) => string;
  /** Tilly's turns (each with a stable key) and the cards among them, as one flat keyed list: a card sits where it was made and never changes parent. */
  interleave: (items: Array<{ key: string; node: ReactNode }>) => ReactNode[];
  /** The cards after the last turn (for a sheet with no turns of its own). */
  tail: ReactNode;
  /** Any card at all, so the sheet shows its answers area. */
  any: boolean;
};

/**
 * The poster port the Ask screen uses: B31's routes, unless the fixture is chosen on purpose (tests, flow F-6).
 * The store build never uses the fixture: with the routes missing it has no port at all (null), so nothing is read
 * and nothing made up is shown.
 */
export function appPosterPort(api: Client, o: { fixtureChosen?: boolean; routeReady?: boolean; store?: boolean } = {}): PosterPort | null {
  const store = o.store ?? isStoreBuild();
  const routeReady = o.routeReady ?? hasRoute("createSubmission");
  if (store) return routeReady ? livePosters(api) : null;
  const fixtureChosen = o.fixtureChosen ?? process.env.EXPO_PUBLIC_TILLY === "fixture";
  return fixtureChosen || !routeReady ? fixturePosters({ posters: (world as unknown as World).posters, anchor: (world as unknown as World).anchor }) : livePosters(api);
}

/** What the "Send us an event" sheet gets in the store build while the submission routes are missing: every step says so plainly. */
export const closedPosters: PosterPort = {
  mode: "live",
  readPoster: () => Promise.reject(new ApiCallError(404, "not_found", "Sending events isn't switched on in this version yet.")),
  readText: () => Promise.reject(new ApiCallError(404, "not_found", "Sending events isn't switched on in this version yet.")),
  confirm: () => Promise.reject(new ApiCallError(404, "not_found", "Sending events isn't switched on in this version yet.")),
};

function useAppPosters(): PosterPort | null {
  const api = useApi();
  return useMemo(() => appPosterPort(api), [api]);
}

/**
 * Until the live reader exists (rows pex47, pex82) only the fixture reads a page; every other page gets the one plain line.
 * The fixture waits a little so "Reading this page…" can be seen; EXPO_PUBLIC_LINK_DELAY_MS lengthens that for a screenshot.
 * The store build always gets the closed reader, even with `EXPO_PUBLIC_TILLY=fixture`.
 */
export function appLinkReader(o: { fixtureChosen?: boolean; store?: boolean } = {}): LinkReader {
  const store = o.store ?? isStoreBuild();
  const fixtureChosen = o.fixtureChosen ?? process.env.EXPO_PUBLIC_TILLY === "fixture";
  if (store || !fixtureChosen) return closedLinkReader;
  const delayMs = process.env.EXPO_PUBLIC_TILLY_FAST === "1" ? 0 : Number(process.env.EXPO_PUBLIC_LINK_DELAY_MS) || 600;
  return fixtureLinkReader({ delayMs });
}

function useAppReader(): LinkReader {
  return useMemo(() => appLinkReader(), []);
}

export function useLinksAndPosters(o: LinksAndPostersOptions): LinksAndPosters {
  const appPosters = useAppPosters();
  const appReader = useAppReader();
  const posters = o.posters === undefined ? appPosters : o.posters;
  const reader = o.reader ?? appReader;
  const pick = o.pick ?? pickPoster;
  const open = o.open ?? openLink;
  const now = o.now ?? Date.now;

  const [extras, setExtras] = useState<Extra[]>([]);
  /** The addresses that have a card, known at once, before the next draw. */
  const carded = useRef(new Set<string>());
  /** The last link that came again, to be spoken where the screen reader has no announcement of its own. */
  const [again, setAgain] = useState<{ n: number; line: string }>({ n: 0, line: "" });
  // The latest values, so a paste or a tap never reads a stale one.
  const live = useRef(o);
  useEffect(() => {
    live.current = o;
  });

  const add = useCallback((e: NewExtra) => {
    setExtras((list) => {
      // One sign-in card, one of each note and one card for each address is enough. A link that comes again moves to the end.
      const had = e.kind === "link" ? list.find((x) => x.kind === "link" && x.url === e.url) : undefined;
      if (had) return [...list.filter((x) => x !== had), { ...had, at: live.current.turns }];
      if (e.kind === "sign-in" && list.some((x) => x.kind === "sign-in")) return list;
      if (e.kind === "note" && list.some((x) => x.kind === "note" && x.text === e.text)) return list;
      return [...list, { ...e, id: uuid(), at: live.current.turns } as Extra];
    });
  }, []);

  const onPasteLink = useCallback((url: string): boolean => {
    if (live.current.offline) return false;
    if (carded.current.has(url)) {
      const line = LINK_WORDS.again(hostLabel(url));
      setAgain((a) => ({ n: a.n + 1, line }));
      if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility?.(line);
    }
    carded.current.add(url);
    add({ kind: "link", url });
    return true;
  }, [add]);

  const onPhoto = useCallback(() => {
    if (live.current.offline) return;
    if (!live.current.signedIn) {
      add({ kind: "sign-in" });
      return;
    }
    // The picker opens inside this tap, which is what a browser needs to let it.
    void (async () => {
      const r = await pick().catch(() => ({ kind: "unavailable" as const }));
      if (r.kind === "picked") add({ kind: "poster", image: r.image });
      else if (r.kind === "wrong_type") add({ kind: "note", text: PHOTO_WORDS.wrongType });
      else if (r.kind === "too_big") add({ kind: "note", text: PHOTO_WORDS.tooBig });
      else if (r.kind === "unavailable") add({ kind: "note", text: PHOTO_WORDS.noPicker });
    })();
  }, [add, pick]);

  const draw = (e: Extra): ReactNode => {
    switch (e.kind) {
      case "link":
        return <LinkCard url={e.url} reader={reader} onScreenshot={onPhoto} onOpenPage={open} now={now} />;
      case "poster":
        return <PosterCard image={e.image} port={posters} signedIn={o.signedIn} onSignIn={o.onSignIn} onPickAgain={onPhoto} now={now} />;
      case "sign-in":
        return <PosterSignIn onSignIn={o.onSignIn} />;
      case "note":
        return <Notice tone="warning" icon="warning-circle">{e.text}</Notice>;
    }
  };
  const card = (e: Extra) => <View key={e.id} testID={`card-${e.kind}`}>{draw(e)}</View>;

  // On a phone the announcement above speaks; on the web this line does. It is there before it has words.
  const spoken = Platform.OS === "web" && extras.length > 0 ? (
    <View key="link-again" role="status" aria-live="polite" testID="link-again" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0 }}>
      {again.line ? <Text key={again.n}>{again.line}</Text> : null}
    </View>
  ) : null;

  return {
    onPasteLink,
    onPhoto,
    askText: wordsWithoutLinks,
    fieldAfterPaste: (text, url) => {
      const all = linksIn(text);
      return all.includes(url) && wordsWithoutLinks(text) === null && all.every((u) => carded.current.has(u)) ? "" : text;
    },
    interleave: (items) => {
      // One flat, keyed list: a card keeps its place in the tree when a turn is added, so it is never remounted.
      const out: ReactNode[] = [];
      items.forEach((item, i) => {
        for (const e of extras) if (e.at === i) out.push(card(e));
        out.push(<Fragment key={item.key}>{item.node}</Fragment>);
      });
      for (const e of extras) if (e.at >= items.length) out.push(card(e));
      out.push(spoken);
      return out;
    },
    tail: [...extras.filter((e) => e.at >= o.turns).map(card), spoken],
    any: extras.length > 0,
  };
}
