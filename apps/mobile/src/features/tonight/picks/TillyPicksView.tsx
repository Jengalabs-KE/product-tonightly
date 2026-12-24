/**
 * The picks shelf, drawn from props (UI plan 2.5, G1 and G8; row pui13). It takes no shell, router or network,
 * so tests and screenshots can draw any state: loading, ready, personalisation off, nothing to suggest, error.
 * `../TillyPicks.tsx` fills it from the picks port, the consent, the location and the city's clock.
 */
import { isMadeUpVenueName, MADE_UP_VENUE } from "@tonightly/contracts";
import { EmptyState, ExploreCard, Icon, SectionHeader, Text, tokens, useTheme } from "@tonightly/ui-native/v2";
import { ScrollView, View } from "react-native";
import { cardHref, cardKey, cardProps, type PicksAudience } from "./model";
import type { PicksCard } from "./port";
import { EMPTY_BODY, EMPTY_TITLE, NOT_PERSONALISED_LINE, PICK_AREA, SEE_MORE, shelfPhase, shelfTitle, tillyLineText } from "./titles";

/** The width of one card on the shelf: the next card shows at its edge on a 390 point phone. */
export const PICK_CARD_WIDTH = 272;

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
  /** Hidden cards the port has been told about: drawn as "Hidden." with no Undo. */
  toldKeys?: ReadonlySet<string>;
  onPickArea?: () => void;
};

const DEFAULT_WHERE = { label: "Near you", near: true };

function TillyLine({ text }: { text: string }) {
  const c = useTheme().colors;
  return (
    <View testID="picks-line" style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: tokens.space.gutter, marginBottom: tokens.space[3] }}>
      <View aria-hidden style={{ width: 28, height: 28, borderRadius: tokens.radius.pill, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
        <Icon name="sparkle" size={16} fill color={c["on-accent"]} />
      </View>
      <View style={{ flex: 1, minHeight: 28, justifyContent: "center" }}><Text variant="body" color="text-2">{text}</Text></View>
    </View>
  );
}

export function TillyPicksView({ now, state, where = DEFAULT_WHERE, cards = [], personalised = false, locationOn = false, onSeeMore, onOpen, onWhy, onNotForMe, hiddenKeys, onUndo, toldKeys, onPickArea }: TillyPicksViewProps) {
  const c = useTheme().colors;
  // The shelf is hidden when it cannot load (spec 2.5): no error box on Today.
  if (state === "error") return null;
  const title = shelfTitle(shelfPhase(now), where);
  const ready = state === "ready" && cards.length > 0;
  const audience: PicksAudience = { personalised, locationOn };
  const line = personalised ? tillyLineText(cards.length, where) : NOT_PERSONALISED_LINE;
  return (
    <View testID="tilly-picks" role="region" aria-label={title} aria-busy={state === "loading" || undefined}>
      <SectionHeader title={title} seeAllLabel={SEE_MORE} onSeeAll={ready ? onSeeMore : undefined} />
      {state === "loading" ? (
        <>
        {/* The line Tilly says comes with the picks: hold its place, so the cards do not drop when it lands. */}
        <View testID="picks-line-hold" aria-hidden style={{ height: 28, marginBottom: tokens.space[3] }} />
        <View testID="picks-loading" style={{ flexDirection: "row", gap: tokens.space[3], paddingHorizontal: tokens.space.gutter, overflow: "hidden" }}>
          {[0, 1, 2].map((i) => <View key={i} style={{ width: PICK_CARD_WIDTH }}><ExploreCard kind="place" title="" meta="" loading /></View>)}
        </View>
        </>
      ) : !ready ? (
        <View testID="picks-empty">
          <EmptyState compact title={EMPTY_TITLE} body={EMPTY_BODY} action={onPickArea ? PICK_AREA : undefined} onAction={onPickArea} />
        </View>
      ) : (
        <>
          <TillyLine text={line} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: tokens.space[3], paddingHorizontal: tokens.space.gutter }} testID="picks-shelf">
            {cards.map((card, i) => (
              <View key={cardKey(card)} style={{ width: PICK_CARD_WIDTH }}>
                {toldKeys?.has(cardKey(card)) ? (
                  <View testID="xc" role="status" aria-live="polite"
                    style={{ flexDirection: "row", alignItems: "center", minHeight: tokens.space["cell-min"], paddingHorizontal: tokens.space[4], borderRadius: tokens.radius.md, backgroundColor: c.fill }}>
                    <Text variant="body" color="text-2">Hidden.</Text>
                  </View>
                ) : (<>
                <ExploreCard
                  {...cardProps(card, audience)}
                  onPress={onOpen && cardHref(card) ? () => onOpen(card, i) : undefined}
                  onWhy={onWhy ? () => onWhy(card) : undefined}
                  onNotForMe={onNotForMe ? () => onNotForMe(card) : undefined}
                  onUndo={onUndo ? () => onUndo(card) : undefined}
                  hidden={hiddenKeys?.has(cardKey(card))}
                />
                {isMadeUpVenueName(card.title) && !hiddenKeys?.has(cardKey(card)) ? <Text variant="footnote" color="text-2">{MADE_UP_VENUE}</Text> : null}
                </>)}
              </View>
            ))}
          </ScrollView>
        </>
      )}
    </View>
  );
}
