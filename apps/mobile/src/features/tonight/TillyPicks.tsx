/**
 * Today: "Tilly's picks for tonight" (UI plan 2.5, G1 and G8; row pui13).
 * Under the live plan: a title that follows the city's clock, one Tilly line, and a shelf of 3 Explore cards
 * with their reasons. "See more" opens Explore set to Tonight.
 *
 * States: loading (3 skeleton cards), ready, personalisation off (the line says so and no personal reason
 * shows), nothing to suggest (with the area picker), and error (the shelf is hidden: Today never shows an
 * error box for a suggestion).
 *
 * `TillyPicksView` draws a state from props, so tests and shots need no shell. `TillyPicks` fills it from the
 * picks port, the personalisation consent, the location and the city's clock.
 */
import { EmptyState, ExploreCard, Icon, SectionHeader, Text, tokens, useTheme } from "@tonightly/ui-native/v2";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useAnalytics } from "@/src/shell/Shell";
import { nav } from "@/src/features/me/nav";
import { WhereSheet } from "../explore/components/LocationParts";
import { useHubLocation } from "../explore/hub/location";
import { useAsync, useWho } from "../explore/hub/useHub";
import { fixturePicksPort } from "./picks/fixture";
import { cardHref, cardKey, cardProps, type PicksAudience } from "./picks/model";
import { PicksWhy } from "./picks/PicksWhy";
import { usePicksPortOverride, type PicksCard, type PicksPort, type PicksReply, type PicksRequest } from "./picks/port";
import { EMPTY_BODY, EMPTY_TITLE, NOT_PERSONALISED_LINE, PICK_AREA, SEE_MORE, shelfPhase, shelfTitle, tillyLineText } from "./picks/titles";
import { usePersonalisation } from "./picks/usePersonalised";

/** The width of one card on the shelf: the next card shows at its edge on a 390 point phone. */
export const PICK_CARD_WIDTH = 272;
/** The page's own side space (Today uses 20; the kit's header adds 16 of its own). */
const PAGE = 20;
/** How long "Hidden. Undo" stays before the port is told (the same 5 seconds as on the card). */
const UNDO_MS = 5000;

export type TillyPicksViewProps = {
  /** The moment, for the title. City time is worked out from it, never the phone's zone. */
  now: Date;
  state: "loading" | "ready" | "empty" | "error";
  /** What the reply says was used. Left out while loading. */
  where?: { label: string; near: boolean };
  cards?: readonly PicksCard[];
  /** Personalisation is on (the person's consent AND the reply). Left out counts as off. */
  personalised?: boolean;
  locationOn?: boolean;
  onSeeMore?: () => void;
  onOpen?: (card: PicksCard, index: number) => void;
  onWhy?: (card: PicksCard) => void;
  onNotForMe?: (card: PicksCard) => void;
  /** Cards already hidden from outside the card (the Why sheet): drawn as "Hidden. Undo". */
  hiddenKeys?: ReadonlySet<string>;
  onUndo?: (card: PicksCard) => void;
  onPickArea?: () => void;
};

const DEFAULT_WHERE = { label: "Near you", near: true };

function TillyLine({ text }: { text: string }) {
  const c = useTheme().colors;
  return (
    <View testID="picks-line" style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: PAGE, marginBottom: tokens.space[3] }}>
      <View aria-hidden style={{ width: 28, height: 28, borderRadius: tokens.radius.pill, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
        <Icon name="sparkle" size={16} fill color={c["on-accent"]} />
      </View>
      <View style={{ flex: 1, minHeight: 28, justifyContent: "center" }}><Text variant="body" color="text-2">{text}</Text></View>
    </View>
  );
}

export function TillyPicksView({ now, state, where = DEFAULT_WHERE, cards = [], personalised = false, locationOn = false, onSeeMore, onOpen, onWhy, onNotForMe, hiddenKeys, onUndo, onPickArea }: TillyPicksViewProps) {
  // The shelf is hidden when it cannot load (spec 2.5): no error box on Today.
  if (state === "error") return null;
  const title = shelfTitle(shelfPhase(now), where);
  const ready = state === "ready" && cards.length > 0;
  const audience: PicksAudience = { personalised, locationOn };
  const line = personalised ? tillyLineText(cards.length, where) : NOT_PERSONALISED_LINE;
  return (
    <View testID="tilly-picks" role="region" aria-label={title} aria-busy={state === "loading" || undefined} style={{ marginHorizontal: -PAGE }}>
      <View style={{ paddingHorizontal: PAGE - tokens.space.gutter }}>
        <SectionHeader title={title} seeAllLabel={SEE_MORE} onSeeAll={ready ? onSeeMore : undefined} />
      </View>
      {state === "loading" ? (
        <View testID="picks-loading" style={{ flexDirection: "row", gap: tokens.space[3], paddingHorizontal: PAGE, overflow: "hidden" }}>
          {[0, 1, 2].map((i) => <View key={i} style={{ width: PICK_CARD_WIDTH }}><ExploreCard kind="place" title="" meta="" loading /></View>)}
        </View>
      ) : !ready ? (
        <View testID="picks-empty">
          <EmptyState compact title={EMPTY_TITLE} body={EMPTY_BODY} action={onPickArea ? PICK_AREA : undefined} onAction={onPickArea} />
        </View>
      ) : (
        <>
          <TillyLine text={line} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: tokens.space[3], paddingHorizontal: PAGE }} testID="picks-shelf">
            {cards.map((card, i) => (
              <View key={cardKey(card)} style={{ width: PICK_CARD_WIDTH }}>
                <ExploreCard
                  {...cardProps(card, audience)}
                  onPress={onOpen && cardHref(card) ? () => onOpen(card, i) : undefined}
                  onWhy={onWhy ? () => onWhy(card) : undefined}
                  onNotForMe={onNotForMe ? () => onNotForMe(card) : undefined}
                  onUndo={onUndo ? () => onUndo(card) : undefined}
                  hidden={hiddenKeys?.has(cardKey(card))}
                />
              </View>
            ))}
          </ScrollView>
        </>
      )}
    </View>
  );
}

/** The city's moment, kept fresh once a minute so the title flips at 17:00 and 23:00 while the screen is open. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function TillyPicks({ port: given }: { port?: PicksPort }) {
  const router = useRouter();
  const analytics = useAnalytics();
  const override = usePicksPortOverride();
  const port = useMemo(() => given ?? override ?? fixturePicksPort(), [given, override]);
  const loc = useHubLocation();
  const personalisation = usePersonalisation();
  const who = useWho();
  const now = useNow();
  const [whyCard, setWhyCard] = useState<PicksCard | null>(null);
  const [areaOpen, setAreaOpen] = useState(false);

  // "Not for me" from the Why sheet: the card collapses to "Hidden. Undo" and, as on the card itself,
  // the port is told only when the 5 seconds end. If the shelf goes away first, the choice stands.
  const [hiddenKeys, setHiddenKeys] = useState<ReadonlySet<string>>(new Set());
  const timers = useRef(new Map<string, { card: PicksCard; timer: ReturnType<typeof setTimeout> }>());
  const tell = (card: PicksCard) => void Promise.resolve(port.notForMe?.({ kind: card.kind, id: card.id })).catch(() => undefined);
  const tellRef = useRef(tell);
  useEffect(() => {
    tellRef.current = tell;
  });
  useEffect(() => {
    const held = timers.current;
    return () => {
      for (const { card, timer } of held.values()) {
        clearTimeout(timer);
        tellRef.current(card);
      }
      held.clear();
    };
  }, []);
  const hideFromSheet = (card: PicksCard) => {
    const key = cardKey(card);
    if (timers.current.has(key)) return;
    setHiddenKeys((s) => new Set(s).add(key));
    timers.current.set(key, { card, timer: setTimeout(() => { timers.current.delete(key); tell(card); }, UNDO_MS) });
  };
  const undoHide = (card: PicksCard) => {
    const key = cardKey(card);
    const held = timers.current.get(key);
    if (held) clearTimeout(held.timer);
    timers.current.delete(key);
    setHiddenKeys((s) => {
      const next = new Set(s);
      next.delete(key);
      return next;
    });
  };

  const request = useMemo<PicksRequest>(
    () => ({ city: "nairobi", window: "tonight", where: loc.state.kind === "device" ? "near_me" : loc.state.kind === "area" ? { area: loc.state.name } : "city", for: "me", limit: 3, source: "today" }),
    [loc.state],
  );
  const known = loc.state.kind !== "loading" && personalisation !== "loading";
  const data = useAsync<PicksReply>(known ? `${who}:picks:${JSON.stringify(request)}` : null, () => port.load(request));

  const reply = data.data;
  const personalised = personalisation === "on" && reply?.personalised === true;
  const locationOn = loc.consent === "yes" && loc.state.kind === "device";
  const audience: PicksAudience = { personalised, locationOn };
  const state = data.status === "error" && !reply ? "error" : !reply ? "loading" : reply.cards.length ? "ready" : "empty";

  return (
    <>
      <TillyPicksView
        now={now}
        state={state}
        where={reply?.where ?? { label: loc.label, near: loc.state.kind === "device" }}
        cards={reply?.cards}
        personalised={personalised}
        locationOn={locationOn}
        onSeeMore={() => router.push("/explore?window=tonight" as never)}
        onOpen={(card, i) => {
          const href = cardHref(card);
          if (!href) return;
          analytics.track("card_tapped", { position: i, target: card.kind === "event" ? "event" : "place" });
          router.push(href as never);
        }}
        onWhy={setWhyCard}
        onNotForMe={tell}
        hiddenKeys={hiddenKeys}
        onUndo={undoHide}
        onPickArea={() => setAreaOpen(true)}
      />
      <PicksWhy
        card={whyCard}
        audience={audience}
        open={whyCard !== null}
        onClose={() => setWhyCard(null)}
        onSettings={() => {
          setWhyCard(null);
          router.push(nav.settings("permissions") as never);
        }}
        onNotForMe={whyCard ? () => hideFromSheet(whyCard) : undefined}
      />
      <WhereSheet open={areaOpen} onClose={() => setAreaOpen(false)} />
    </>
  );
}
