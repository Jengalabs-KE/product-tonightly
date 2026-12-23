/**
 * A plan's link, opened in the app (plan/25). Yes, No or Suggest, with no account needed.
 *
 * - Signed out: the answer is a guest's, and this phone keeps the proof of it.
 * - Signed in and on the plan already: the plan itself opens.
 * - Signed in and not on it: Yes and No join as yourself. A suggestion is a guest's, so it is made from the link, and
 *   that place can be moved to the account.
 * An ordinary plan's link asks to join it instead. A cancelled, full or old link says so in plain words.
 */
import { ApiCallError, GUEST_WORDS_KEEP_DAYS, GUEST_WORDS_MAX, GUEST_WORDS_PER_PLAN, iDecideClosedLine, inWords, isMadeUpVenueName, MADE_UP_VENUE, REPORT_KEEP_YEARS, tidyWords, whenIn, wordCount, type GuestIDecide, type IDecideWhen, type ResponseOf } from "@tonightly/contracts";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { APP_LINKS_ON, PLATFORM } from "@/src/shell/config";
import { Screen } from "@/src/shell/Screen";
import { useApi, useSession, useShell } from "@/src/shell/Shell";
import { Button, Chip, ChipRow, EmptyState, Field, LoadingState, Notice, Sheet, space, Text, useHaptics } from "@/src/ui";
import { answerAsSelf, claimingClient, claimPlace, dropPlace, guestClient, heldPlace, keepPlace, readJoin, type GuestCardData, type HeldPlace, type SelfResult } from "../data/guestLink";
import { planLink } from "../logic/invite";
import { LAST_DAY, suggestionLine, whoLine } from "../logic/iDecide";
import { addDays, dayOf, dayText } from "../logic/time";
import { AskHero, Block, PickRow, WhenPicker } from "../ui/iDecide";
import { PlanHeader, useBack } from "../ui/parts";

const POLL_MS = 15_000;
const CODE = /^[A-Za-z0-9_-]{6,16}$/;
/** What the API calls a guest who gave no name. */
const NO_NAME = "Guest";
type Spot = ResponseOf<"findGuestSpots">["spots"][number];
type Dead = "gone" | "bad_token" | "ended" | "called_off";

const DEAD: Record<Dead, { title: string; text: string }> = {
  gone: { title: "This link has expired", text: "Ask whoever sent it for a new one." },
  bad_token: { title: "Your spot on this plan has ended", text: "The organiser may have reset the link or removed you. Ask them for the new link. If this link still works, you can start again as a new guest." },
  ended: { title: "This plan has ended", text: "It's over, so there's nothing left to answer." },
  called_off: { title: "This plan was called off", text: "The organiser called it off. There's nothing left to answer." },
};

export function LinkPlanScreen() {
  const { code: raw } = useLocalSearchParams<{ code: string }>();
  const s = useSession();
  const code = raw && CODE.test(raw) ? raw : null;
  const userId = s.status === "signedIn" ? s.user.id : null;
  if (!code) return <Ended kind="gone" />;
  // A new session or another link starts over: nothing of the last reader's answer stays on screen.
  return <LinkPlan key={`${code} ${userId ?? ""}`} code={code} me={s.status === "signedIn" ? { id: s.user.id, firstName: s.user.firstName ?? null } : null} />;
}

function Ended({ kind, onAgain }: { kind: Dead; onAgain?: () => void }) {
  const router = useRouter();
  const back = useBack("/tonight");
  return (
    <Screen testID={`link-${kind}`}>
      <PlanHeader title="Plan" onBack={back} />
      <EmptyState title={DEAD[kind].title} body={DEAD[kind].text} action={onAgain ? "Start again as a new guest" : "See what's on"} onAction={onAgain ?? (() => router.replace("/tonight"))} />
    </Screen>
  );
}

type Me = { id: string; firstName: string | null };

function LinkPlan({ code, me }: { code: string; me: Me | null }) {
  const shell = useShell();
  const { kv } = shell;
  const api = useApi();
  const router = useRouter();
  const back = useBack("/tonight");
  const myId = me?.id ?? null;
  const [card, setCard] = useState<GuestCardData | null>(null);
  const [held, setHeld] = useState<HeldPlace | null>(null);
  const [dead, setDead] = useState<Dead | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ result: Extract<SelfResult, { kind: "leave" | "joined" }>; again?: (leaveFirst: boolean) => void } | null>(null);
  const [asked, setAsked] = useState(false);
  const busyRef = useRef(false);
  const heldRef = useRef<HeldPlace | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const hold = useCallback((h: HeldPlace | null) => { heldRef.current = h; setHeld(h); }, []);

  /** True when the page is finished because of it. */
  const ended = useCallback((e: unknown): boolean => {
    const c = e instanceof ApiCallError ? (e.code as string) : "";
    if (c === "guest_token_invalid") setDead("bad_token");
    else if (c === "link_gone") setDead("gone");
    else return false;
    return true;
  }, []);
  const readCard = useCallback(() => guestClient(shell, heldRef.current?.token ?? null).call("getGuestPlan", { params: { linkCode: code } }), [shell, code]);

  const load = useCallback(async () => {
    setError(null);
    try {
      if (!heldRef.current) hold(await heldPlace(kv, myId, code));
      const c = await readCard();
      // Someone on the plan has more than this page: the plan itself.
      if (myId && (await api.call("getPlan", { params: { planId: c.planId } }).then(() => true, () => false))) {
        if (alive.current) router.replace(`/plan/${c.planId}` as never);
        return;
      }
      if (alive.current) setCard(c);
    } catch (e) {
      if (alive.current && !ended(e)) setError(messageFor(e));
    }
  }, [kv, myId, code, readCard, api, router, hold, ended]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => {
    if (dead || !card) return;
    const t = setInterval(() => {
      if (AppState.currentState !== "active" || busyRef.current) return;
      readCard().then((c) => { if (alive.current && !busyRef.current) setCard(c); }, ended);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [dead, card, readCard, ended]);

  /** One change at a time. A refusal says why, and the page then shows the plan as it stands now. */
  const run = async (key: string, work: () => Promise<void>): Promise<boolean> => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await work();
      return true;
    } catch (e) {
      if (!ended(e)) {
        setError(messageFor(e));
        if (e instanceof ApiCallError && e.status >= 400 && e.status < 500) await readCard().then(setCard, ended);
      }
      return false;
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(null);
    }
  };

  const landed = async (r: SelfResult, again?: (leaveFirst: boolean) => void) => {
    if (r.kind === "joined") {
      if (r.note) setAsking({ result: r });
      else router.replace(`/plan/${r.planId}` as never);
    } else if (r.kind === "leave") setAsking({ result: r, again });
    else if (r.kind === "asked") setAsked(true);
    else if (r.kind === "stopped") setNotice(r.note);
    else {
      setCard(await readCard());
      setError("The plan changed, so your answer wasn't saved. Have a look, then answer again.");
    }
  };

  if (dead) return <Ended kind={dead} onAgain={dead === "bad_token" ? () => void dropPlace(kv, myId, code).catch(() => undefined).then(() => { hold(null); setDead(null); setCard(null); void load(); }) : undefined} />;
  if (!card)
    return (
      <Screen testID="link-plan">
        <PlanHeader title="Plan" onBack={back} />
        {error ? <View style={{ gap: space[4] }}><Notice tone="error">{error}</Notice><Button kind="tinted" onPress={() => void load()}>Try again</Button></View> : <LoadingState label="Loading the plan" />}
      </Screen>
    );
  if (card.status === "expired") return <Ended kind="ended" />;
  if (!card.iDecide && card.status === "cancelled") return <Ended kind="called_off" />;
  if (!card.iDecide && card.status === "happened") return <Ended kind="ended" />;

  const join = (leaveFirst?: boolean) => void run("join", async () => {
    const r = await api.call("joinPlan", { body: { linkCode: code, ...(leaveFirst === undefined ? {} : { leaveFirst }) } });
    await landed(readJoin(r) ?? { kind: "joined", planId: r.planId, note: null }, join);
  });
  const guest = () => guestClient(shell, heldRef.current?.token ?? null);
  const params = { linkCode: code };
  const rev = card.iDecide?.rev ?? 0;
  const joinAsGuest = async (state: "in" | "out" | "invited", name?: string) => {
    const r = await guest().call("joinGuestPlan", { params, body: { state, rev, ...(name ? { firstName: name } : {}) } });
    hold({ token: r.token, mine: true });
    setCard(r.card);
    // The answer is in even when the phone could not keep its proof: say what that means.
    await keepPlace(kv, myId, code, r.token).catch(() => setNotice("This phone couldn't remember your answer, so you can't change it once you leave this page."));
  };
  /** Searching and suggesting need a place on the plan. It is added with no answer yet. */
  const beHere = async (name?: string) => { if (!heldRef.current) await joinAsGuest("invited", name ?? me?.firstName ?? undefined); };
  const answer = (state: "in" | "out", name?: string, leaveFirst?: boolean) => void run(state, async () => {
    if (heldRef.current) setCard(await guest().call("answerGuestPlan", { params, body: { state, rev } }));
    else if (me) await landed(await answerAsSelf(api, guest(), code, state, rev, messageFor, leaveFirst), (l) => answer(state, name, l));
    else await joinAsGuest(state, name);
  });
  const claim = () => void run("claim", async () => {
    const r = await claimPlace(claimingClient(shell, heldRef.current!.token), code);
    if (r.kind === "joined") await dropPlace(kv, myId, code).catch(() => undefined);
    await landed(r);
  });
  const notMe = () => void run("not-me", async () => {
    await dropPlace(kv, myId, code);
    hold(null);
    setCard(await readCard());
  });

  const sheet = (
    <Sheet open={!!asking} title={asking?.result.kind === "leave" ? "Leave the other plan?" : "You're on the plan"} onClose={() => setAsking(null)}>
      <View style={{ gap: space[4], paddingHorizontal: space.gutter }}>
        <Text variant="body" color="text-2">{asking?.result.kind === "leave" ? `This plan was made from ${asking.result.organiser ? `${asking.result.organiser}'s plan` : "one"}, which you're already in. You can be in one of them.` : asking?.result.note ?? ""}</Text>
        {asking?.result.kind === "leave" ? <Button full onPress={() => { const go = asking.again; setAsking(null); go?.(true); }}>Leave it and join this one</Button>
          : <Button full onPress={() => { const r = asking?.result; setAsking(null); if (r?.kind === "joined") router.replace(`/plan/${r.planId}` as never); }}>Open the plan</Button>}
        {asking?.result.kind === "leave" ? <View style={{ alignItems: "center" }}><Button kind="plain" onPress={() => setAsking(null)}>Stay where I am</Button></View> : null}
      </View>
    </Sheet>
  );
  const waiting = asked ? <Notice tone="info">Asked to join. The organiser lets people in one by one. The plan shows up in your Plans once they do.</Notice> : null;

  if (!card.iDecide)
    return (
      <Screen testID="link-ordinary" style={{ gap: space[4] }}>
        <PlanHeader title="Plan" onBack={back} />
        <Block title={card.title ?? "You're invited to a plan"} note={[card.organiser ? `${card.organiser} is organising it` : null, card.date ? dayText(card.date) : null].filter(Boolean).join(" · ") || undefined}>
          <Text variant="body" color="text-2">{me ? "Join it here. It then shows in your Plans." : "Sign in to join it here, or answer on the web page with no account."}</Text>
          {waiting}
          {notice ? <Notice tone="plain">{notice}</Notice> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          {me ? (asked ? null : <Button full loading={busy === "join"} onPress={() => join()} testID="link-join">Join the plan</Button>) : <Button full onPress={() => router.push("/welcome")}>Sign in</Button>}
          {me ? null : <WebPage code={code} onFail={setError} />}
        </Block>
        {sheet}
      </Screen>
    );
  return (
    <Screen testID="link-plan" style={{ gap: space[4] }}>
      <PlanHeader title="Plan" onBack={back} />
      <AskHero facts={card.iDecide} by={card.organiser && card.iDecide.phase === "asking" ? `${card.organiser} is asking` : "Plansy"} />
      <GuestView
        card={card} d={card.iDecide} me={me} held={held} busy={busy} error={error} notice={notice} waiting={waiting}
        onAnswer={answer} onClaim={claim} onNotMe={notMe}
        onFind={async (q, name) => { let spots: Spot[] | null = null; await run("find", async () => { await beHere(name); spots = (await guest().call("findGuestSpots", { params, query: { q } })).spots; }); return spots; }}
        onSuggest={(body, name) => run("suggest", async () => { await beHere(name); setCard(await guest().call("suggestGuestPlan", { params, body })); setNotice("Your suggestion is in."); })}
        onWords={(text, name) => run("suggest", async () => { await beHere(name); setCard(await guest().call("sayGuestWords", { params, body: { text } })); setNotice("Your suggestion is in."); })}
        onDeleteWords={() => run("delete-words", async () => { setCard(await guest().call("deleteGuestWords", { params })); setNotice("Your suggestion is deleted."); })}
        onName={(firstName) => run("name", async () => setCard(await guest().call("renameGuest", { params, body: { firstName } })))}
        onForget={() => run("forget", async () => { await guest().call("deleteGuestMyData", { params, body: { confirm: "DELETE" } }); await dropPlace(kv, myId, code).catch(() => undefined); hold(null); setCard(await readCard()); setNotice("Deleted. This plan keeps nothing about you now."); })}
      />
      {card.status !== "cancelled" && card.iDecide.phase !== "asking" && card.you ? (
        <Block title="The bill" note="If someone splits the bill, your part of it is on the web page behind this link."><WebPage code={code} onFail={setError} /></Block>
      ) : null}
      {sheet}
    </Screen>
  );
}

/** The web page behind the link. On Android a build that opens these links itself would only get this screen back. */
function WebPage({ code, onFail }: { code: string; onFail: (m: string) => void }) {
  if (APP_LINKS_ON && PLATFORM === "android") return null;
  return <Button kind="tinted" size="sm" onPress={() => void Linking.openURL(planLink(code)).catch(() => onFail("Your phone couldn't open the web page."))}>Open the web page</Button>;
}

type SuggestKind = "time" | "place" | "words";

function GuestView({ card, d, me, held, busy, error, notice, waiting, onAnswer, onClaim, onNotMe, onFind, onSuggest, onWords, onDeleteWords, onName, onForget }: {
  card: GuestCardData; d: GuestIDecide; me: Me | null; held: HeldPlace | null; busy: string | null; error: string | null; notice: string | null; waiting: React.ReactNode;
  onAnswer: (s: "in" | "out", name?: string) => void; onClaim: () => void; onNotMe: () => void;
  onFind: (q: string, name?: string) => Promise<Spot[] | null>; onSuggest: (b: { when: IDecideWhen } | { placeId: string }, name?: string) => Promise<boolean>;
  onWords: (text: string, name?: string) => Promise<boolean>; onDeleteWords: () => Promise<boolean>; onName: (n: string) => Promise<boolean>; onForget: () => Promise<boolean>;
}) {
  const play = useHaptics();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<SuggestKind | null>(null);
  const [when, setWhen] = useState<IDecideWhen>(() => whenIn(d.start, d.timeZone));
  const [query, setQuery] = useState("");
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const [text, setText] = useState("");
  const [forget, setForget] = useState(false);
  const [now] = useState(() => new Date());

  // Made on this phone while signed out, and someone is signed in now: whose it is, only they can say.
  const whose = !!me && !!held && !held.mine;
  const you = whose ? null : card.you;
  const open = d.phase === "asking" || d.phase === "on";
  // An answer to the old time is not an answer to this one.
  const said = !you || d.askAgain ? "invited" : you.state;
  const who = card.organiser ?? "The organiser";
  const what = d.changed === "place" ? "place" : "time";
  const count = d.inCount === 0 ? "No one is in yet" : inWords(d.inCount);
  const mine = d.mySuggestion ? suggestionLine(d.mySuggestion, d.timeZone) : null;
  const typed = d.words?.mine ?? null;
  const closed = iDecideClosedLine(d);
  const names = whoLine(card.names, d);
  const today = dayOf(now, d.timeZone);
  const given = name.trim() || undefined;
  const start = (k: SuggestKind) => { setKind(k); if (k === "words") setText(typed ?? ""); if (k === "time") setWhen(whenIn(d.start, d.timeZone)); };
  const done = (ok: boolean) => { if (ok) { setKind(null); setSpots(null); setQuery(""); } };
  const kinds = (["time", "place", "words"] as const).filter((k) => (k === "time" ? !d.timeFixed : k === "words" ? d.words?.open === true : true));
  const label = { time: "Another time", place: "Another place", words: "In your own words" };

  if (whose)
    return (
      <Block title="Is that you?" testID="whose-place">
        <Text variant="body" color="text-2">{`This phone is already on the plan as ${card.you?.firstName === NO_NAME || !card.you ? "a guest with no name" : card.you.firstName}. You're signed in${me.firstName ? ` as ${me.firstName}` : ""}.`}</Text>
        {open ? <Text variant="body" color="text-2">{moveWords(!!typed)}</Text> : null}
        <Text variant="body" color="text-2">If it isn&apos;t you, that person stays on the plan, but can&apos;t change their answer from this phone any more.</Text>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {open ? <Button full loading={busy === "claim"} disabled={!!busy} onPress={onClaim} testID="claim">That&apos;s me, move it to my account</Button> : null}
        <Button full kind="tinted" loading={busy === "not-me"} disabled={!!busy} onPress={onNotMe} testID="not-me">That&apos;s not me</Button>
      </Block>
    );

  return (
    <>
      {isMadeUpVenueName(d.place.name) ? <Text variant="label">{MADE_UP_VENUE}</Text> : null}
      {d.phase === "off" ? <View testID="is-off"><Notice tone="plain">{`${card.organiser ? `${card.organiser} called it off.` : "The organiser called it off."} There's nothing left to answer.`}</Notice></View> : null}
      {d.phase === "over" ? <View testID="is-over"><Notice tone="plain">This one is over, so there&apos;s nothing left to answer.</Notice></View> : null}
      {open ? (
        <>
          {closed ? <Notice tone="warning">{`${closed} ${who} decides.`}</Notice> : null}
          <Block testID="answer">
            <View aria-live="polite" style={{ gap: space[1] }}>
              <Text variant="headline" heading>{d.askAgain ? `The ${what} changed after you answered. Can you make it?` : said === "in" ? "You said yes" : said === "out" ? "You said no" : d.phase === "on" ? "Can you make it?" : "Are you in?"}</Text>
              <Text variant="body" color="text-2">{`${count}${d.inBeforeChange > 0 ? `. ${d.inBeforeChange} said yes before the ${what} changed` : ""}.`}</Text>
            </View>
            {d.full && said !== "in" ? <View testID="is-full"><Notice tone="plain">This plan is full, so it can&apos;t take another yes.</Notice></View> : null}
            {!you && !me ? <Field label="Your first name (you can leave it out)" value={name} onChangeText={setName} maxLength={40} autoCapitalize="words" autoComplete="given-name" testID="guest-name" /> : null}
            <View style={{ flexDirection: "row", gap: space[3] }}>
              <View style={{ flex: 1 }}><Button full kind={said === "in" ? "tinted" : "filled"} selected={said === "in"} icon={said === "in" ? "check-circle" : undefined} loading={busy === "in"} disabled={!!busy || (d.full && you?.state !== "in")} onPress={() => { if (said !== "in") onAnswer("in", given); }} testID="say-yes">Yes</Button></View>
              <View style={{ flex: 1 }}><Button full kind="tinted" selected={said === "out"} icon={said === "out" ? "check-circle" : undefined} loading={busy === "out"} disabled={!!busy} onPress={() => { if (said !== "out") onAnswer("out", given); }} testID="say-no">No</Button></View>
            </View>
            {waiting}
            {me && !you ? <Text variant="footnote" color="text-muted">{`You're signed in${me.firstName ? ` as ${me.firstName}` : ""}, so your answer counts as you.${d.phase === "asking" ? " To suggest something, do it before you answer: once you're on the plan with your account, you can't." : ""}`}</Text> : null}
            {error ? <Notice tone="error">{error}</Notice> : null}
          </Block>
          {d.phase === "asking" ? (
            <Block title={mine || typed ? "Your suggestion" : "Got a better idea?"} testID="suggest">
              {mine ? <Text variant="body-lg">{mine}</Text> : null}
              {typed ? <View testID="my-words"><Text variant="body-lg">{typed}</Text></View> : null}
              {mine || typed ? <Text variant="body" color="text-2">{`${who} can see it and decides.`}</Text> : null}
              {notice ? <View aria-live="polite"><Text variant="body" color="text-2">{notice}</Text></View> : null}
              {kind === null ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
                  {typed && d.words!.open && d.words!.left > 0 ? <Button kind="tinted" size="sm" disabled={!!busy} onPress={() => start("words")} testID="words-edit">Edit</Button> : null}
                  {typed ? <Button kind="tinted" size="sm" loading={busy === "delete-words"} disabled={!!busy} onPress={() => { play("warning"); void onDeleteWords(); }} testID="words-delete">Delete</Button> : null}
                  <Button kind="plain" disabled={!!busy || (d.full && !you)} onPress={() => start(d.timeFixed ? "place" : "time")} testID="suggest-open">{mine || typed ? "Suggest something else instead" : "Suggest something else"}</Button>
                </View>
              ) : (
                <>
                  {d.timeFixed && d.place.kind === "event" ? <Text variant="body" color="text-2">The event sets the time, so you can&apos;t suggest another one.</Text> : null}
                  {me && !you ? <Text variant="footnote" color="text-muted">{`This puts you on the plan as ${me.firstName ?? "a guest"}, from the link, with no answer yet.`}</Text> : null}
                  {kinds.length > 1 ? <ChipRow label="What would you suggest?">{kinds.map((k) => <Chip key={k} selected={kind === k} onPress={() => start(k)}>{label[k]}</Chip>)}</ChipRow> : null}
                  {kind === "time" && !d.timeFixed ? (
                    <>
                      <WhenPicker value={when} onChange={setWhen} today={today} to={addDays(today, LAST_DAY)} />
                      <Button full loading={busy === "suggest"} disabled={!!busy} onPress={() => void onSuggest({ when }, given).then(done)} testID="suggest-time">Suggest this time</Button>
                    </>
                  ) : kind === "words" && d.words?.open ? (
                    <WordsField who={who} value={text} onChange={setText} mine={typed} left={d.words.left} busy={busy === "suggest"} onSend={(t) => void onWords(t, given).then(done)} />
                  ) : kind === "place" ? (
                    <>
                      <Field label="Name of the place" icon="magnifying-glass" value={query} onChangeText={setQuery} maxLength={60} returnKeyType="search" testID="spot-q" />
                      <Button kind="tinted" size="sm" loading={busy === "find"} disabled={!!busy || query.trim().length < 2} onPress={() => void onFind(query.trim(), given).then((r) => { if (r) setSpots(r); })} testID="spot-find">Find</Button>
                      {spots?.length === 0 ? <Text variant="body" color="text-2">We don&apos;t have a place by that name. Try part of the name.</Text> : null}
                      {spots?.map((s) => <PickRow key={s.placeId} name={s.name} meta={[isMadeUpVenueName(s.name) ? MADE_UP_VENUE : null, s.meta].filter(Boolean).join(" · ") || null} action="Suggest" label={`Suggest ${s.name}`} disabled={!!busy} onPress={() => void onSuggest({ placeId: s.placeId }, given).then(done)} />)}
                    </>
                  ) : null}
                  <View style={{ alignItems: "center" }}><Button kind="plain" onPress={() => setKind(null)}>Not now</Button></View>
                </>
              )}
            </Block>
          ) : null}
        </>
      ) : null}
      {d.phase !== "asking" && notice ? <Notice tone="plain">{notice}</Notice> : null}
      {typed && d.phase !== "asking" ? (
        <Block title="What you suggested" testID="own-words">
          <Text variant="body-lg">{typed}</Text>
          <Text variant="footnote" color="text-muted">{`${who} can see it until you delete it, or until ${GUEST_WORDS_KEEP_DAYS} days after the plan's date.`}</Text>
          <Button kind="tinted" size="sm" loading={busy === "delete-words"} disabled={!!busy} onPress={() => { play("warning"); void onDeleteWords(); }}>Delete my suggestion</Button>
        </Block>
      ) : null}
      {!open && error ? <Notice tone="error">{error}</Notice> : null}
      {open && names ? <Block title="Who's in" testID="who-in"><Text variant="body" color="text-2">{names}</Text></Block> : null}
      {open && you && you.firstName === NO_NAME ? (
        <Block title="Add your name" note={`So ${card.organiser ?? "the organiser"} knows it's you`}>
          <Field label="Your first name" value={name} onChangeText={setName} maxLength={40} autoCapitalize="words" autoComplete="given-name" testID="guest-rename" />
          <Button kind="tinted" size="sm" loading={busy === "name"} disabled={!!busy || !given} onPress={() => void onName(name.trim()).then((ok) => { if (ok) setName(""); })} testID="guest-rename-save">Save name</Button>
        </Block>
      ) : null}
      {open && me && you ? (
        <Block title="Keep it in your account?" testID="move-place">
          <Text variant="body" color="text-2">{`You're on this plan from the link, as ${you.firstName}. ${moveWords(!!typed)}`}</Text>
          <Button kind="tinted" size="sm" loading={busy === "claim"} disabled={!!busy} onPress={onClaim} testID="claim">Move it to my account</Button>
        </Block>
      ) : null}
      {open ? <Text variant="footnote" color="text-muted">{`${who} decides. Anyone who says yes can see the first names of the others who are in. Open this link again to change your answer.`}</Text> : null}
      {you ? <View style={{ alignItems: "center" }}><Button kind="plain" onPress={() => setForget(true)} testID="forget">Delete my answers</Button></View> : null}
      <Sheet open={forget} title="Delete my answers?" onClose={() => setForget(false)}>
        <View style={{ gap: space[4], paddingHorizontal: space.gutter }}>
          <Text variant="body" color="text-2">{`Everything Plansy keeps about you for this plan is deleted: your name, your answer, your suggestions, any photos and your part of a bill. If something you typed was reported, our safety desk keeps its copy for ${REPORT_KEEP_YEARS} years. This can't be undone.`}</Text>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button full loading={busy === "forget"} onPress={() => { play("warning"); void onForget().then((ok) => { if (ok) setForget(false); }); }} testID="forget-yes">Delete</Button>
          <View style={{ alignItems: "center" }}><Button kind="plain" onPress={() => setForget(false)}>Keep them</Button></View>
        </View>
      </Sheet>
    </>
  );
}

const moveWords = (typed: boolean) =>
  `If you move it to your account, the plan shows in your Plans. Your answer, the time or place you suggested and any part of the bill go with it, and can't be moved back.${typed ? " What you typed in your own words is deleted, because only people answering from the link can have one." : ""}`;

/** One line, plain text. `tidyWords` and `wordCount` are the API's own, so the count shown is the count that is checked. */
function WordsField({ who, value, mine, left, busy, onChange, onSend }: { who: string; value: string; mine: string | null; left: number; busy: boolean; onChange: (v: string) => void; onSend: (t: string) => void }) {
  if (left <= 0) return <Text variant="body" color="text-2">{`You have typed ${GUEST_WORDS_PER_PLAN} suggestions on this plan, and that is the most.`}</Text>;
  const text = tidyWords(value);
  const n = wordCount(text);
  const over = n - GUEST_WORDS_MAX;
  return (
    <>
      <View testID="words-note">
        <Text variant="footnote" color="text-muted">{`${who} sees this, with your first name or “Guest”. Other people on the plan don't. It is deleted ${GUEST_WORDS_KEEP_DAYS} days after the plan's date, or when you delete it. If it is reported, our safety desk keeps a copy for ${REPORT_KEEP_YEARS} years.`}</Text>
        <Text variant="footnote" weight={600}>Please do not add phone numbers or private details.</Text>
      </View>
      <Field label="Your suggestion, in your own words" multiline value={value} onChangeText={onChange} error={over > 0 ? `${over} too many. Keep it to ${GUEST_WORDS_MAX} characters.` : undefined} hint={`${n} of ${GUEST_WORDS_MAX}`} testID="words-input" />
      <Button full loading={busy} disabled={busy || n === 0 || over > 0 || text === mine} onPress={() => onSend(text)} testID="words-send">{mine ? "Save the change" : "Send my suggestion"}</Button>
      {left < GUEST_WORDS_PER_PLAN ? <Text variant="footnote" color="text-muted">{`You can type ${left} more on this plan.`}</Text> : null}
    </>
  );
}
