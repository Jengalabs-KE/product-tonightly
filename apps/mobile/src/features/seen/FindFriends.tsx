/**
 * Find friends (plan/13 V13): people from your crews and plans, and your own invite link.
 * Plansy never reads the phone's contacts here: contact matching waits for the advocate's review.
 */
import { Button, Card, EmptyState, Notice, space, Text } from "../me/kit";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Share, View } from "react-native";
import { Screen } from "@/src/shell/Screen";
import { useApi, useSession } from "@/src/shell/Shell";
import { useLoad } from "../me/data/load";
import { SAVING, useKept, useWanted } from "../me/data/choices";
import { sayError } from "../me/data/say";
import { useFollow } from "../me/data/social";
import { nav } from "../me/nav";
import { LoadError, Loading, nameOf, OpensSoon, PageHeader, Row, Section } from "../me/ui";
import { inviteUrl, useSeenApi, type InviteLink } from "./client";

/** "2 crews · 1 plan" */
export function sharedLine(p: { sharedCrews: number; sharedPlans: number }): string {
  const parts: string[] = [];
  if (p.sharedCrews) parts.push(p.sharedCrews === 1 ? "1 crew" : `${p.sharedCrews} crews`);
  if (p.sharedPlans) parts.push(p.sharedPlans === 1 ? "1 plan" : `${p.sharedPlans} plans`);
  return parts.length ? `In ${parts.join(" · ")} with you` : "";
}

export function FindFriendsScreen() {
  const router = useRouter();
  const api = useApi();
  const seenApi = useSeenApi();
  const session = useSession();
  const member = session.status === "signedIn" && session.user.kind === "member";
  const people = useLoad(() => api.call("plannedWith"), "planned-with", member);
  const sendFollow = useFollow();
  const wanted = useWanted("follow");
  useKept("follow", ({ userId, on }) => people.write((d) => ({ people: d.people.map((p) => (p.userId === userId ? { ...p, following: on } : p)) })), people.reload);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<InviteLink | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);

  if (!member) {
    return (
      <Screen testID="find-friends">
        <PageHeader title="Find friends" />
        <EmptyState kind="quiet-feed" title="Find your people." body="Sign in to follow friends from your crews, or share your invite link." action="Sign in" onAction={() => router.push("/welcome")} />
      </Screen>
    );
  }

  const getLink = async () => {
    setLinkBusy(true);
    setError(null);
    try {
      setLink(await seenApi.call("createInviteLink"));
    } catch (e) {
      setError(sayError(e));
    } finally {
      setLinkBusy(false);
    }
  };

  const share = async (l: InviteLink) => {
    try {
      await Share.share({ message: `Follow me on Plansy, so we can see where each other goes: ${inviteUrl(l)}` });
    } catch {
      // The person closed the share sheet: nothing to do.
    }
  };

  const list = people.data?.people ?? [];
  return (
    <Screen testID="find-friends">
      <PageHeader title="Find friends" sub="From your crews and plans, or by link" />
      <View style={{ gap: space[4] }}>
        <Section title="People you plan with">
          {people.loading ? <Loading rows={3} /> : people.notServed ? <OpensSoon what="People you plan with" /> : people.error ? <LoadError message={people.error} onRetry={() => void people.reload()} /> : list.length === 0 ? (
            <EmptyState kind="quiet-feed" title="No crew-mates yet." body="Start a plan or a crew: the people in it show up here to follow." action="Start a plan" onAction={() => router.push("/plans")} />
          ) : (
            <Card flat style={{ paddingHorizontal: space[3] }}>
              {list.map((p, i) => (
                <Row key={p.userId} label={nameOf(p)} detail={sharedLine(p) || (p.handle ? `@${p.handle}` : null)} last={i === list.length - 1} testID={`friend-${p.userId}`}
                  onPress={() => router.push(nav.user(p.userId) as never)}
                  // An unfollow on its way is not offered back as done.
                  right={wanted(p.userId) === false ? <Text variant="footnote" color="muted">{SAVING}</Text> : wanted(p.userId) ?? p.following ? <Text variant="footnote" color="muted">Following</Text> : (
                    <Button size="xs" onPress={() => void sendFollow({ userId: p.userId, name: nameOf(p) }, true)} testID={`follow-${p.userId}`}>Follow</Button>
                  )} />
              ))}
            </Card>
          )}
        </Section>

        <Section title="Your invite link" footer="Anyone with the link can follow you for 30 days. Plansy never reads your phone's contacts.">
          <Card flat style={{ padding: space[3], gap: space[3] }}>
            {link ? (
              <>
                <Text variant="body" testID="invite-url">{inviteUrl(link)}</Text>
                <Button onPress={() => void share(link)} testID="share-invite">Share link</Button>
              </>
            ) : (
              <Button variant="secondary" loading={linkBusy} onPress={() => void getLink()} testID="get-invite">Get my invite link</Button>
            )}
          </Card>
        </Section>
        {error ? <Notice tone="error">{error}</Notice> : null}
      </View>
    </Screen>
  );
}
