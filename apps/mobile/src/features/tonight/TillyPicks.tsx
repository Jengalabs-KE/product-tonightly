/**
 * Today: "Tilly's picks for tonight" (UI plan 2.5, G1 and G8; row pui13).
 * Under the live plan: a title that follows the city's clock, one Tilly line, and a shelf of 3 Explore cards
 * with their reasons. "See more" opens Explore set to Tonight.
 *
 * States: loading (3 skeleton cards), ready, personalisation off (the line says so and no personal reason
 * shows), nothing to suggest (with the area picker), and error (the shelf is hidden: Today never shows an
 * error box for a suggestion).
 *
 * `picks/TillyPicksView.tsx` draws a state from props. This file fills it from the picks port, the
 * personalisation consent, the location and the city's clock.
 */
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAnalytics } from "@/src/shell/Shell";
import { useKept } from "@/src/features/me/data/choices";
import { nav } from "@/src/features/me/nav";
import { WhereSheet } from "../explore/components/LocationParts";
import { useHubLocation } from "../explore/hub/location";
import { useAsync, useWho } from "../explore/hub/useHub";
import { fixturePicksPort } from "./picks/fixture";
import { picksFixtureAllowed } from "./picks/fixtureGate";
import { cardHref, cardKey, type PicksAudience } from "./picks/model";
import { PicksWhy } from "./picks/PicksWhy";
import { usePicksPortOverride, type PicksCard, type PicksPort, type PicksReply, type PicksRequest } from "./picks/port";
import { TillyPicksView } from "./picks/TillyPicksView";
import { usePersonalisation } from "./picks/usePersonalised";

export { PICK_CARD_WIDTH, TillyPicksView, type TillyPicksViewProps } from "./picks/TillyPicksView";

/** How long "Hidden. Undo" stays before the port is told (the same 5 seconds as on the card). */
const UNDO_MS = 5000;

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
  // No port given: the fixture only in a dev build or with the explicit fixture flag. Otherwise no shelf.
  const port = useMemo(() => given ?? override ?? (picksFixtureAllowed() ? fixturePicksPort() : null), [given, override]);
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
  // Cards the port has been told about: drawn as "Hidden." with no Undo (the choice can no longer be taken back).
  const [toldKeys, setToldKeys] = useState<ReadonlySet<string>>(new Set());
  const tell = (card: PicksCard) => void Promise.resolve(port?.notForMe?.({ kind: card.kind, id: card.id })).catch(() => undefined);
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
    timers.current.set(key, {
      card,
      timer: setTimeout(() => {
        timers.current.delete(key);
        tell(card);
        setToldKeys((s) => new Set(s).add(key));
      }, UNDO_MS),
    });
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
  // The personalisation answer is part of the key: when it changes (a withdrawal in Settings), the reply is asked again.
  const data = useAsync<PicksReply>(known && port ? `${who}:${personalisation}:picks:${JSON.stringify(request)}` : null, () => port!.load(request));
  // At the tap the server still has the yes, so what was read then can be chosen from the person's taste: read again
  // once it has the no, or once nobody can say what it has.
  useKept("consent", (row) => {
    if (row.type === "personalisation") data.reload();
  }, data.reload);

  const reply = data.data;
  // Personal lines need the person's own yes AND the reply saying it was personalised: either one off means off.
  const personalised = personalisation === "on" && reply?.personalised === true;
  const locationOn = loc.consent === "yes" && loc.state.kind === "device";
  const audience: PicksAudience = { personalised, locationOn };
  const state = data.status === "error" && !reply ? "error" : !reply ? "loading" : reply.cards.length ? "ready" : "empty";

  if (!port) return null;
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
        toldKeys={toldKeys}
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
