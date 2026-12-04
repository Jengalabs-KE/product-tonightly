/**
 * A shelf of up to 3 shared ideas: a title, one line that says who it is for, and cards drawn on the kit's Explore
 * card with `shared` on. The crew page ("Ideas for this crew") and Tilly's picks for a plan use this one shelf, so
 * the rule is in one place. States: loading (3 skeleton cards), cards, nothing fits, couldn't load, and nothing at
 * all while there is no route behind the port.
 */
import { Button, ExploreCard, Notice, Text, tokens, useTheme } from "@tonightly/ui-native/v2";
import { useRouter } from "expo-router";
import { View } from "react-native";
import type { IdeasTarget } from "./port";
import { SHARED_LIMIT, type SharedCard } from "./shared";
import { useIdeas } from "./useIdeas";

const space = tokens.space;

export const WORDS = {
  /** The line under the title. It says the ideas are for everyone, not for one person. */
  forEveryone: "Picked to fit everyone in the crew.",
  failed: "Couldn't load ideas. Try again.",
  tryAgain: "Try again",
  emptyTitle: "No ideas for this time",
} as const;

function href(c: SharedCard): string | null {
  if (c.rawKind === "place") return `/place/${encodeURIComponent(c.id)}`;
  if (c.rawKind === "event") return `/event/${encodeURIComponent(c.id)}`;
  // A thing to do has no page yet (row pui34).
  return null;
}

export function IdeasShelf({ title, target, memberNames, testID }: { title: string; target: IdeasTarget; memberNames: readonly string[]; testID: string }) {
  const router = useRouter();
  const c = useTheme().colors;
  const { state, retry } = useIdeas(target, memberNames);
  if (state.status === "unavailable") return null;
  return (
    <View testID={testID} style={{ gap: space[3] }}>
      <View style={{ gap: space[1] }}>
        <Text variant="title-3" heading>{title}</Text>
        <Text variant="footnote" color="text-muted">{WORDS.forEveryone}</Text>
      </View>
      {state.status === "loading" ? (
        <View testID={`${testID}-loading`} role="progressbar" aria-label="Loading ideas" aria-busy style={{ gap: space[4] }}>
          {Array.from({ length: SHARED_LIMIT }, (_, i) => <ExploreCard key={i} loading kind="place" title="" meta="" shared />)}
        </View>
      ) : null}
      {state.status === "ready" ? (
        <View style={{ gap: space[4] }}>
          {state.ideas.cards.map((card) => {
            const to = href(card);
            return (
              <ExploreCard
                key={`${card.rawKind}:${card.id}`}
                kind={card.kind}
                title={card.title}
                verified={card.verified}
                photo={card.photo}
                meta={card.meta}
                reasons={card.reasons}
                shared
                personalised={false}
                social={card.social}
                warning={card.warning}
                unconfirmed={card.unconfirmed}
                buzz={card.buzz}
                onPress={to ? () => router.push(to as never) : undefined}
              />
            );
          })}
          {state.ideas.leftOutLine ? <View testID={`${testID}-left-out`}><Text variant="footnote" color="text-muted">{state.ideas.leftOutLine}</Text></View> : null}
        </View>
      ) : null}
      {state.status === "empty" ? (
        <View testID={`${testID}-empty`} style={{ borderRadius: tokens.radius.md, backgroundColor: c.fill, padding: space[4], gap: space[1] }}>
          <Text variant="headline">{WORDS.emptyTitle}</Text>
          <Text variant="footnote" color="text-muted">{state.sentence}</Text>
        </View>
      ) : null}
      {state.status === "error" ? (
        <View testID={`${testID}-error`} style={{ gap: space[2] }}>
          <Notice tone="error">{WORDS.failed}</Notice>
          <Button kind="tinted" size="sm" onPress={retry}>{WORDS.tryAgain}</Button>
        </View>
      ) : null}
    </View>
  );
}
