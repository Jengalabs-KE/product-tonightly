"use client";
// The Takes tab on a place page, v3 style (`take-posted`, `place`): your friends' Takes first when you
// are signed in (team review 9.3), then everyone's, newest first, as photo-first cards. Signed in, the
// list is read again with your sign-in, so your own reactions show and you can react; signed out it
// stays the list the server drew. Only live Takes reach other people (the API decides). Cards here
// show no photos: on the place page photos appear only with the author's place-page consent (ps204),
// which other readers cannot see; opening a Take shows its photos.
import { useEffect, useState } from "react";
import { Notice, Text } from "@tonightly/ui-web";
import { friendsOnPlace, withReaction, type FriendsRow, type ReactionKind } from "../_lib/feed";
import type { Take } from "../_lib/takes";
import { TakeFeedCard } from "./TakeFeedCard";
import { useLowData } from "@/src/consumer/me/look";
import { useTakesCalls } from "./useTakesCalls";

export function PlaceTakesLive({ placeId, initial }: { placeId: string; initial: Take[] }) {
  const { calls, signedIn } = useTakesCalls();
  const lowData = useLowData();
  const [all, setAll] = useState<Take[]>(initial);
  const [friends, setFriends] = useState<Take[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    let gone = false;
    calls.friendsOn(placeId).then((r) => !gone && setFriends(friendsOnPlace(r.takes)), () => undefined);
    calls.placeTakes(placeId).then((r) => !gone && setAll(r.takes), () => undefined);
    return () => { gone = true; };
  }, [calls, placeId, signedIn]);

  const patch = (id: string, f: (t: Take) => Take) => {
    setAll((l) => l.map((t) => (t.id === id ? f(t) : t)));
    setFriends((l) => l.map((t) => (t.id === id ? f(t) : t)));
  };
  const react = async (t: Take, kind: ReactionKind, on: boolean) => {
    setError(null);
    patch(t.id, (x) => withReaction(x, kind, on));
    try {
      const summary = await calls.react(t.id, kind, on);
      patch(t.id, (x) => ({ ...x, reactions: summary }));
    } catch (e) {
      patch(t.id, (x) => withReaction(x, kind, !on));
      setError(e instanceof Error ? e.message : "That didn't work on our side.");
    }
  };
  const friendIds = new Set(friends.map((t) => t.id));
  // Your own Take first, as v3 shows it after posting; then everyone else's, newest first.
  const rest = [...all.filter((t) => t.mine), ...all.filter((t) => !t.mine && !friendIds.has(t.id))];
  const card = (t: Take) => <TakeFeedCard key={t.id} lowData={lowData} noPhoto take={t} signedIn={signedIn} onReact={signedIn ? (k, on) => void react(t, k, on) : undefined} />;
  return (
    <div className="c-stack" data-testid="place-takes">
      {friends.length ? (
        <section className="c-stack" aria-label="From your friends" data-testid="place-friends-takes">
          <Text variant="label" as="h3">From your friends</Text>
          {friends.map(card)}
        </section>
      ) : null}
      {friends.length && rest.length ? <Text variant="label" as="h3">Everyone</Text> : null}
      {rest.map(card)}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}

/** The Friends row's value on a place page: signed out it asks for a sign-in; signed in it loads. */
export function FriendsRatingValue({ placeId }: { placeId: string }) {
  const { calls, signedIn, loading } = useTakesCalls();
  const [row, setRow] = useState<FriendsRow | "loading">("loading");
  useEffect(() => {
    if (!signedIn) return;
    let gone = false;
    calls.friendsRow(placeId).then((r) => !gone && setRow(r), () => !gone && setRow(null));
    return () => { gone = true; };
  }, [calls, placeId, signedIn]);
  if (loading) return <>…</>;
  if (!signedIn) return <a href={`/sign-in?next=${encodeURIComponent(`/places/${placeId}`)}`}>Sign in to see friends&apos; ratings</a>;
  if (row === "loading") return <>…</>;
  return <>{row ? `${(Math.round(row.rating * 2) / 2).toFixed(1)} from ${row.count} ${row.count === 1 ? "friend" : "friends"}` : "No friends' Takes yet"}</>;
}
