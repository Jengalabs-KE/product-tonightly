/**
 * Save from a link (prototype v3 `paste-link`). Paste, pick the place, save. The link is never fetched.
 * `SaveLinkView` takes how to search and how to save, so tests can drive it; `SaveLinkScreen` wires the real routes.
 */
import type { ResponseOf } from "@tonightly/contracts";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { useAnalytics, useApi, useSession, useShell } from "@/src/shell/Shell";
import { useOwnPage } from "@/src/shell/onePerson";
import { Screen } from "@/src/shell/Screen";
import { Button, Field, IconButton, Notice, Pressable, Text, radius, space, useTheme } from "@/src/ui";
import { categoryWord } from "../hub/words";
import { NOTE, NOTHING_FOUND, PASTE_LABEL, PASTE_PLACEHOLDER, PICK_HEAD, SAVE_FAILED, SAVE_LABEL, SEARCH_FAILED, SIGN_IN_LINE, SUBTITLE, TITLE, placeQuery, readPasted, saveBody, savedLine, sharedText } from "./model";
import { forgetKeptLink, keepLink, readKeptLink, type KeptLink } from "./kept";

export type FoundPlace = ResponseOf<"searchPlaces">["places"][number];
export type SearchPlaces = (query: { q: string; limit: number }) => Promise<FoundPlace[]>;
export type SavePlace = (body: { placeId: string; sourceLink: string }) => Promise<void>;

type Address = { url?: string; text?: string };
/** A page someone else opened: the link they shared is not used. */
const NOT_THEIRS: Address = {};

export function SaveLinkScreen() {
  const api = useApi();
  const router = useRouter();
  const session = useSession();
  const analytics = useAnalytics();
  const given = useLocalSearchParams<Address>();
  const params = useOwnPage() ? given : NOT_THEIRS;
  const signedIn = session.status === "signedIn" && session.user.kind !== "guest";
  const search = useMemo<SearchPlaces>(() => async (query) => (await api.call("searchPlaces", { query })).places, [api]);
  const save = useMemo<SavePlace>(() => async (body) => {
    await api.call("createSave", { body });
    analytics.track("place_saved", { target: "place" });
  }, [analytics, api]);
  const { kv } = useShell();
  // Area names tell two places with one name apart. Without them the list still works.
  const [areaNames, setAreaNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    api.call("listAreas", { query: { city: "nairobi" } })
      .then((r) => live && setAreaNames(Object.fromEntries(r.areas.map((a) => [a.id, a.name]))))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api]);
  const shared = sharedText({ url: typeof params.url === "string" ? params.url : undefined, text: typeof params.text === "string" ? params.text : undefined });
  const [restored, setRestored] = useState<KeptLink | null>(null);
  const opened = useRef(false);
  // What was kept for sign-in is used when this page opens with nothing shared, and dropped whenever the page is in
  // front again, so a later sign-in from somewhere else does not land here.
  useFocusEffect(useCallback(() => {
    const first = !opened.current;
    opened.current = true;
    void readKeptLink(kv).then((k) => {
      if (first && !shared && k) setRestored(k);
      return forgetKeptLink(kv);
    });
  }, [kv, shared]));
  return (
    <SaveLinkView
      key={restored ? "kept" : "new"}
      initial={restored?.pasted ?? shared}
      kept={restored}
      search={search}
      save={save}
      signedIn={signedIn}
      areaNames={areaNames}
      onSignIn={(draft) => void keepLink(kv, draft).then(() => router.push("/sign-in" as never))}
      onDone={() => (router.canGoBack() ? router.back() : router.replace("/tonight" as never))}
    />
  );
}

export function SaveLinkView({ initial = "", kept = null, search, save, signedIn, areaNames = {}, onSignIn, onDone }: {
  initial?: string;
  /** The search words and picked place from before sign-in. */
  kept?: KeptLink | null;
  search: SearchPlaces;
  save: SavePlace;
  signedIn: boolean;
  /** Area id to area name. */
  areaNames?: Record<string, string>;
  onSignIn: (draft: KeptLink) => void;
  onDone: () => void;
}) {
  const c = useTheme().colors;
  const [pasted, setPasted] = useState(initial);
  const read = readPasted(pasted);
  const link = read.kind === "ready" ? read.link : null;
  // The search box starts with the words that came with the link; the person can change them.
  const [term, setTerm] = useState(kept?.term ?? (read.kind === "ready" ? read.words : ""));
  const [found, setFound] = useState<{ term: string; places: FoundPlace[]; failed?: boolean } | null>(null);
  const [pick, setPick] = useState<KeptLink["pick"]>(kept?.pick ?? null);
  const [tries, setTries] = useState(0);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");

  useEffect(() => {
    const q = placeQuery(term);
    if (!link || !q) return;
    let live = true;
    const t = setTimeout(() => {
      search(q).then((places) => live && setFound({ term, places })).catch(() => live && setFound({ term, places: [], failed: true }));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [link, search, term, tries]);

  const current = found && found.term === term && placeQuery(term) ? found : null;
  const places = current && !current.failed ? current.places : null;
  // The picked place stays on screen even when the search has not answered, or no longer lists it.
  const listed = pick && !places?.some((p) => p.id === pick.id) ? [pick, ...(places ?? [])] : (places ?? []);
  const onSave = async () => {
    if (!link || !pick) return;
    setState("saving");
    try {
      await save(saveBody(link, pick.id));
      setState("saved");
    } catch {
      setState("failed");
    }
  };

  // Back goes where Done goes: to the page that opened this one, or to Today after a share.
  const head = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
      <IconButton icon="caret-left" label="Back" onPress={onDone} />
      <Text variant="title-1" heading style={{ flex: 1 }}>{TITLE}</Text>
    </View>
  );
  if (state === "saved") {
    return (
      <Screen testID="save-link" bottom={<Button full onPress={onDone} testID="save-link-done">Done</Button>}>
        <View style={{ gap: space[3] }}>
          {head}
          <Notice tone="success" icon="seal-check">{savedLine(pick?.name ?? "the place")}</Notice>
        </View>
      </Screen>
    );
  }
  return (
    <Screen
      testID="save-link"
      bottom={signedIn
        ? <Button full disabled={!link || !pick} loading={state === "saving"} onPress={onSave} testID="save-link-save">{SAVE_LABEL}</Button>
        : <Button full onPress={() => onSignIn({ pasted, term, pick })} testID="save-link-sign-in">Sign in</Button>}
    >
      <View style={{ gap: space[3] }}>
        {head}
        <Text variant="callout" color="text-muted">{SUBTITLE}</Text>
        <Field
          label={PASTE_LABEL}
          placeholder={PASTE_PLACEHOLDER}
          value={pasted}
          onChangeText={(t) => { setPasted(t); setPick(null); setFound(null); const r = readPasted(t); setTerm(r.kind === "ready" ? r.words : ""); }}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          icon={"link" as never}
          error={read.kind === "error" ? read.message : undefined}
          testID="save-link-field"
        />
        {!signedIn ? <Notice tone="plain">{SIGN_IN_LINE}</Notice> : null}
        {link ? (
          <View style={{ gap: space[3] }}>
            <Text variant="headline">{PICK_HEAD}</Text>
            <Field label="Place name" hideLabel placeholder="Name of the place" value={term} onChangeText={(t) => { setTerm(t); setPick(null); }} icon="magnifying-glass" testID="save-link-search" />
            {places && places.length === 0 && !pick ? <Text variant="callout" color="text-muted">{NOTHING_FOUND}</Text> : null}
            {current?.failed ? (
              <View style={{ gap: space[2] }}>
                <Notice tone="error">{SEARCH_FAILED}</Notice>
                <Button kind="tinted" size="sm" onPress={() => { setFound(null); setTries((n) => n + 1); }} testID="save-link-search-retry">Try again</Button>
              </View>
            ) : null}
            {listed.map((p) => {
              const about = [categoryWord(p.category, p.subcategory), p.areaId ? areaNames[p.areaId] : null].filter((x): x is string => !!x);
              return (
              <Pressable
                key={p.id}
                feedback="dim"
                role="radio"
                aria-checked={pick?.id === p.id}
                aria-label={[p.name, ...about].join(", ")}
                onPress={() => setPick(p)}
                style={{ minHeight: 56, paddingHorizontal: space[4], justifyContent: "center", borderRadius: radius.md, borderWidth: 2, borderColor: pick?.id === p.id ? c.primary : c.hair, backgroundColor: c.surface }}
                testID={`save-link-place-${p.id}`}
              >
                <Text variant="headline">{p.name}</Text>
                <Text variant="footnote" color="text-muted">{about.join(" · ")}</Text>
              </Pressable>
              );
            })}
            <Text variant="footnote" color="text-muted">{NOTE}</Text>
          </View>
        ) : null}
        {state === "failed" ? <Notice tone="error">{SAVE_FAILED}</Notice> : null}
      </View>
    </Screen>
  );
}
