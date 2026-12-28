/**
 * Opening a friend's invite link (`/seen?view=invite&token=…`): who sent it, and Follow.
 * Following is one way: you follow them; they choose for themselves whether to follow you.
 */
import { Avatar, Button, Card, EmptyState, space, Text } from "../me/kit";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { Screen } from "@/src/shell/Screen";
import { useSession } from "@/src/shell/Shell";
import { useLoad } from "../me/data/load";
import { SAVING, useKept, useWanted } from "../me/data/choices";
import { useFollow } from "../me/data/social";
import { nav } from "../me/nav";
import { LoadError, Loading, nameOf, OpensSoon, PageHeader } from "../me/ui";
import { tokenFrom, useSeenApi } from "./client";
import { seenLinks } from "./links";

export function InviteScreen({ token: raw }: { token: string }) {
  const router = useRouter();
  const seenApi = useSeenApi();
  const session = useSession();
  const token = tokenFrom(raw);
  const invite = useLoad(() => seenApi.call("getInvite", { params: { token: token! } }), `invite:${token}`, token !== null);
  const sendFollow = useFollow();
  const wanted = useWanted("follow");
  useKept("follow", ({ userId, on }) => invite.write((d) => (d.inviter.id === userId ? { ...d, following: on } : d)), invite.reload);

  if (!token) {
    return (
      <Screen testID="invite">
        <PageHeader title="Invite" />
        <EmptyState kind="quiet-feed" title="That link isn't complete." body="Ask your friend to send it again, or copy all of it." action="Find friends" onAction={() => router.replace(seenLinks.findFriends() as never)} />
      </Screen>
    );
  }

  const d = invite.data;
  const who = d ? nameOf(d.inviter) : "";
  const signedIn = session.status === "signedIn";
  const member = signedIn && session.user.kind === "member";
  return (
    <Screen testID="invite">
      <PageHeader title="Invite" />
      {invite.loading ? <Loading rows={1} /> : invite.notServed ? <OpensSoon what="Invite links" /> : invite.error ? <LoadError message={invite.error} onRetry={() => void invite.reload()} /> : d ? (
        <Card flat style={{ padding: space[4], gap: space[3], alignItems: "center" }}>
          <Avatar name={who} size={space[16]} decorative />
          <Text variant="title-3" style={{ textAlign: "center" }}>{d.mine ? "This is your invite link" : `${who} invited you to Plansy`}</Text>
          {d.mine ? (
            <Text variant="body" color="text-2" style={{ textAlign: "center" }}>Send it to a friend. When they open it, they can follow you.</Text>
          ) : wanted(d.inviter.id) === false ? (
            // An unfollow on its way is not offered back as done.
            <Text variant="body" color="text-2" testID="invite-saving">{SAVING}</Text>
          ) : wanted(d.inviter.id) ?? d.following ? (
            <View style={{ gap: space[3], alignItems: "center" }}>
              <Text variant="body" color="text-2" style={{ textAlign: "center" }} testID="invite-following">{`You follow ${who}. Their Takes show in Seen.`}</Text>
              <Button onPress={() => router.replace(nav.seen() as never)} testID="open-seen">Open Seen</Button>
            </View>
          ) : !signedIn ? (
            <Button onPress={() => router.push("/welcome")} testID="invite-sign-in">Sign in to follow</Button>
          ) : !member ? (
            <Text variant="body" color="text-2" style={{ textAlign: "center" }}>Get the app to follow friends.</Text>
          ) : (
            <View style={{ gap: space[3], alignItems: "center" }}>
              <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{`Follow ${who} to see their Takes in Seen.`}</Text>
              <Button onPress={() => void sendFollow({ userId: d.inviter.id, name: who }, true, () => seenApi.call("acceptInvite", { params: { token } }))} testID="invite-follow">{`Follow ${who}`}</Button>
            </View>
          )}
        </Card>
      ) : null}
    </Screen>
  );
}
