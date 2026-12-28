/**
 * One Take with its reactions, the venue's one reply and the comments (docs/product/06 G9 to G11).
 * Comments are a public conversation between the commenter and the Take's author: only the author
 * replies to a comment; others read and vote comments up or down. The author can edit, delete and
 * turn comments off; anyone can report.
 */
import { Avatar, Button, Card, Chip, IconButton, Notice, Sheet, space, Text, TextField, useTheme } from "../me/kit";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { BLOCKED_WORDS, BlockSheet } from "../me/BlockSheet";
import { useB17 } from "../me/data/client";
import { useLoad } from "../me/data/load";
import { useFollows } from "../me/data/social";
import type { Comment, ReactionKind, ReportTargetType, Take } from "../me/data/types";
import { nav } from "../me/nav";
import { ago, artFor, LoadError, Loading, nameOf, OpensSoon, PageHeader, Row } from "../me/ui";
import { ReportSheet } from "./Report";
import { TakeBlock } from "./TakeBlock";

export function TakeView({ takeId }: { takeId: string }) {
  const router = useRouter();
  const api = useApi();
  const b17 = useB17();
  const analytics = useAnalytics();
  const session = useSession();
  const c = useTheme().colors;
  const me = session.status === "signedIn" ? session.user : null;
  const follows = useFollows();

  const take = useLoad(() => b17.call("getTake", { params: { takeId } }), `take:${takeId}`, true, { onFocus: true });
  const t = take.data?.take ?? null;
  const where = useLoad(async () => {
    if (!t) return null;
    if (t.target.kind === "place") {
      const { place } = await api.call("getPlace", { params: { placeId: t.target.placeId } });
      return { name: place.name, art: artFor(place.category, place.subcategory), href: nav.place(place.id) };
    }
    const { event } = await api.call("getEvent", { params: { eventId: t.target.eventId } });
    return { name: event.title, art: artFor(event.category), href: nav.event(event.id) };
  }, `where:${t?.id ?? ""}`, !!t);
  const comments = useLoad(() => b17.call("listTakeComments", { params: { takeId }, query: { limit: 100 } }), `comments:${takeId}:${t ? (t.commentsOff ? "off" : "on") : "-"}`, !!t && !t.commentsOff);
  const [moreComments, setMoreComments] = useState(false);
  const loadMoreComments = async () => {
    const after = comments.data?.nextAfter;
    if (!after) return;
    setMoreComments(true);
    try {
      const next = await b17.call("listTakeComments", { params: { takeId }, query: { after, limit: 100 } });
      comments.setData((d) => (d ? { comments: [...d.comments, ...next.comments.filter((c) => !d.comments.some((x) => x.id === c.id))], nextAfter: next.nextAfter } : next));
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setMoreComments(false);
    }
  };

  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState<{ type: ReportTargetType; id: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [blockAsk, setBlockAsk] = useState(false);
  /** Which Take's author was blocked from here: its page then says so in place of the Take. */
  const [blockedOn, setBlockedOn] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setTake = (next: Take) => take.setData(() => ({ take: next }));

  const react = async (kind: ReactionKind, on: boolean) => {
    if (!t || !me) return router.push("/welcome");
    setError(null);
    try {
      const summary = await b17.call(on ? "reactToTake" : "unreactToTake", { params: { takeId: t.id, kind } });
      setTake({ ...t, reactions: summary });
      if (on) analytics.track("reaction", { kind });
    } catch (e) {
      setError(messageFor(e));
    }
  };

  const sending = useRef(false);
  const send = async () => {
    const body = text.trim();
    // A ref, not state: two taps in one frame must not send twice.
    if (!body || sending.current || !t) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      const { comment } = await b17.call("createTakeComment", { params: { takeId: t.id }, body: { body, ...(replyTo ? { parentId: replyTo.id } : {}) } });
      comments.setData((d) => (d ? { ...d, comments: [...d.comments, comment] } : { comments: [comment], nextAfter: null }));
      setTake({ ...t, commentCount: t.commentCount + 1 });
      setText("");
      setReplyTo(null);
      analytics.track("comment", {});
    } catch (e) {
      setError(messageFor(e));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const vote = async (cm: Comment, value: -1 | 0 | 1) => {
    try {
      const { comment } = await b17.call("voteTakeComment", { params: { takeId, commentId: cm.id }, body: { value } });
      comments.setData((d) => (d ? { ...d, comments: d.comments.map((x) => (x.id === cm.id ? comment : x)) } : d));
    } catch (e) {
      setError(messageFor(e));
    }
  };

  const removeComment = async (cm: Comment) => {
    try {
      await b17.call("deleteTakeComment", { params: { takeId, commentId: cm.id } });
      comments.setData((d) => (d ? { ...d, comments: d.comments.filter((x) => x.id !== cm.id) } : d));
      if (t) setTake({ ...t, commentCount: Math.max(0, t.commentCount - 1) });
    } catch (e) {
      setError(messageFor(e));
    }
  };

  const setCommentsOff = async (off: boolean) => {
    if (!t) return;
    setMenu(false);
    try {
      const r = await b17.call("updateTake", { params: { takeId: t.id }, body: { commentsOff: off } });
      setTake(r.take);
    } catch (e) {
      setError(messageFor(e));
    }
  };

  const remove = async () => {
    if (!t) return;
    setBusy(true);
    try {
      await b17.call("deleteTake", { params: { takeId: t.id } });
      setConfirmDelete(false);
      if (router.canGoBack()) router.back();
      else router.replace("/me");
    } catch (e) {
      setError(messageFor(e));
      setConfirmDelete(false);
    } finally {
      setBusy(false);
    }
  };

  if (blockedOn === takeId) return <Screen testID="take-blocked"><PageHeader title="Take" /><Notice tone="success">{BLOCKED_WORDS}</Notice></Screen>;
  if (take.loading) return <Screen><PageHeader title="Take" /><Loading /></Screen>;
  if (take.notServed) return <Screen><PageHeader title="Take" /><OpensSoon plural what="Takes" /></Screen>;
  if (take.error || !t) return <Screen><PageHeader title="Take" /><LoadError message={take.error ?? "This Take isn't available."} onRetry={() => void take.reload()} /></Screen>;

  const byParent = new Map<string | null, Comment[]>();
  for (const cm of comments.data?.comments ?? []) byParent.set(cm.parentId, [...(byParent.get(cm.parentId) ?? []), cm]);
  const canComment = !!me && me.kind === "member" && !t.commentsOff && t.status === "live";

  const commentRow = (cm: Comment, depth: number) => {
    const mine = !!me && cm.author?.id === me.id;
    return (
      <View key={cm.id} style={{ marginLeft: depth * space[8], paddingVertical: space[3], borderBottomWidth: 0.5, borderBottomColor: c.hair, gap: space[2] }} testID={`comment-${cm.id}`}>
        <View style={{ flexDirection: "row", gap: space[3], alignItems: "center" }}>
          <Avatar name={nameOf(cm.author)} size={space[8]} decorative />
          <Text variant="label" style={{ flex: 1 }}>{nameOf(cm.author)}{cm.byTakeAuthor ? <Text variant="caption" color="primary"> · author</Text> : null}</Text>
          <Text variant="caption" color="muted">{ago(cm.createdAt)}</Text>
        </View>
        <Text variant="body">{cm.status === "live" ? cm.body : cm.status === "removed" ? "Removed by our team for breaking the community rules." : "This comment is hidden while we check it."}</Text>
        <View style={{ flexDirection: "row", gap: space[2], alignItems: "center", flexWrap: "wrap" }}>
          <Chip size="sm" icon="thumbs-up" selectedLook="soft" selected={cm.myVote === 1} onPress={me && !mine ? () => void vote(cm, cm.myVote === 1 ? 0 : 1) : undefined}>{String(cm.up)}</Chip>
          <Chip size="sm" icon="hand-palm" selectedLook="soft" selected={cm.myVote === -1} onPress={me && !mine ? () => void vote(cm, cm.myVote === -1 ? 0 : -1) : undefined}>{String(cm.down)}</Chip>
          {t.mine && depth === 0 && !cm.byTakeAuthor && canComment ? <Button variant="ghost" size="xs" onPress={() => setReplyTo(cm)}>Reply</Button> : null}
          {mine ? <Button variant="ghost" size="xs" onPress={() => void removeComment(cm)}>Delete</Button> : null}
          {!mine && me ? <Button variant="ghost" size="xs" onPress={() => setReport({ type: "comment", id: cm.id })}>Report</Button> : null}
        </View>
      </View>
    );
  };

  return (
    <Screen
      testID="take-view"
      bottom={canComment ? (
        <View style={{ gap: space[2] }}>
          {replyTo ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
              <Text variant="caption" color="muted" style={{ flex: 1 }}>{`Replying to ${nameOf(replyTo.author)}`}</Text>
              <Button variant="ghost" size="xs" onPress={() => setReplyTo(null)}>Cancel</Button>
            </View>
          ) : null}
          <View style={{ flexDirection: "row", gap: space[2], alignItems: "flex-end" }}>
            <View style={{ flex: 1 }}>
              <TextField label={replyTo ? "Your reply" : "Add a comment"} hideLabel placeholder={replyTo ? "Your reply" : t.mine ? "Add a note" : `Ask ${nameOf(t.author)} something`} value={text} onChangeText={setText} maxLength={1000} testID="comment-input" />
            </View>
            <Button size="sm" disabled={!text.trim()} loading={busy} onPress={() => void send()} testID="comment-send">Send</Button>
          </View>
        </View>
      ) : undefined}
    >
      <PageHeader title={where.data?.name ?? "Take"} sub={t.target.kind === "event" ? "Event" : undefined}
        right={<IconButton icon="list-bullets" label="More" onPress={() => setMenu(true)} />} />

      <TakeBlock take={t} art={where.data?.art} onReact={(k, on) => void react(k, on)} mutual={follows.isMutual(t.author?.id)}
        onAuthor={t.author && !t.mine ? () => router.push(nav.user(t.author!.id) as never) : undefined} />

      {where.data ? <Button variant="ghost" size="sm" icon="map-pin" style={{ alignSelf: "flex-start", marginTop: space[2] }} onPress={() => router.push(where.data!.href as never)}>{`Open ${where.data.name}`}</Button> : null}

      {t.reply ? (
        <Card flat style={{ padding: space[4], marginTop: space[3], gap: space[2] }}>
          <Text variant="overline" color="muted" heading>Reply from the venue</Text>
          <Text variant="body">{t.reply.body}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text variant="caption" color="muted">{ago(t.reply.updatedAt)}</Text>
            {me ? <Button variant="ghost" size="xs" onPress={() => setReport({ type: "reply", id: t.reply!.id })}>Report</Button> : null}
          </View>
        </Card>
      ) : null}

      {error ? <View style={{ marginTop: space[3] }}><Notice tone="error">{error}</Notice></View> : null}

      <View style={{ marginTop: space[5] }}>
        <Text variant="title-3" heading>Comments</Text>
        <Text variant="caption" color="muted" style={{ marginTop: space[1] }}>Only the author replies to comments. Everyone can vote them up or down.</Text>
        {t.commentsOff ? <Text variant="body" color="text-2" style={{ marginTop: space[3] }}>{t.mine ? "You turned comments off." : "Comments are off for this Take."}</Text> :
          comments.loading ? <Loading /> : comments.notServed ? <OpensSoon plural what="Comments" /> : comments.error ? <LoadError message={comments.error} onRetry={() => void comments.reload()} /> : (
            <View style={{ marginTop: space[2] }}>
              {(byParent.get(null) ?? []).length === 0 ? <Text variant="body" color="text-2" style={{ marginTop: space[2] }}>No comments yet.</Text> : null}
              {(byParent.get(null) ?? []).map((cm) => (
                <View key={cm.id}>
                  {commentRow(cm, 0)}
                  {(byParent.get(cm.id) ?? []).map((r) => commentRow(r, 1))}
                </View>
              ))}
              {comments.data?.nextAfter ? <Button variant="secondary" size="sm" loading={moreComments} onPress={() => void loadMoreComments()} style={{ marginTop: space[3], alignSelf: "flex-start" }}>More comments</Button> : null}
            </View>
          )}
        {!me ? <Button variant="secondary" size="sm" style={{ marginTop: space[3], alignSelf: "flex-start" }} onPress={() => router.push("/welcome")}>Sign in to comment</Button> : null}
      </View>

      <Sheet open={menu} title="This Take" onClose={() => setMenu(false)}>
        {t.mine ? (
          <View>
            <Row icon="pencil-simple-line" label="Edit" onPress={() => { setMenu(false); router.push(nav.edit(t) as never); }} />
            <Row icon="list-bullets" label={t.commentsOff ? "Turn comments on" : "Turn comments off"} onPress={() => void setCommentsOff(!t.commentsOff)} />
            <Row icon="x" label="Delete" danger last onPress={() => { setMenu(false); setConfirmDelete(true); }} testID="take-delete" />
          </View>
        ) : (
          <View>
            {t.author ? <Row icon="user-circle" label={`${nameOf(t.author)}'s profile`} onPress={() => { setMenu(false); router.push(nav.user(t.author!.id) as never); }} /> : null}
            <Row icon="warning-circle" label="Report this Take" danger last={!me || !t.author} onPress={() => { setMenu(false); setReport({ type: "take", id: t.id }); }} testID="take-report" />
            {me && t.author ? <Row icon="x" label={`Block ${nameOf(t.author)}`} danger last onPress={() => { setMenu(false); setBlockAsk(true); }} testID="take-block" /> : null}
          </View>
        )}
      </Sheet>

      <Sheet open={confirmDelete} title="Delete this Take?" onClose={() => setConfirmDelete(false)}>
        <View style={{ gap: space[3] }}>
          <Text variant="body" color="text-2">It goes from the place page, your profile and your friends' feeds. You can't undo this.</Text>
          <Button variant="danger" full loading={busy} onPress={() => void remove()} testID="take-delete-confirm">Delete Take</Button>
          <Button variant="ghost" full onPress={() => setConfirmDelete(false)}>Keep it</Button>
        </View>
      </Sheet>

      {blockAsk && t.author ? <BlockSheet userId={t.author.id} name={nameOf(t.author)} onClose={() => setBlockAsk(false)}
        onBlocked={() => { setBlockAsk(false); setBlockedOn(takeId); void follows.reload(); }} /> : null}
      {report ? <ReportSheet open targetType={report.type} targetId={report.id} onClose={() => setReport(null)} /> : null}
    </Screen>
  );
}
