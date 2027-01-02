/** Pitch (screen 26): the counter, search inside the plan, Tilly's picks (when there are any), and what's pitched so far. */
import { allGoneText, TABLE_STATUS_TEXT } from "@tonightly/contracts";
import { Card, Countdown, Illustration, Notice, PitchCounter, Text, TextField, TillyAvatar } from "@tonightly/ui-native";
import { Button } from "../ui/Button";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { useHaptics } from "@tonightly/ui-native/v2";
import { Appear } from "@/src/ui/motion";
import { ScrollView, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Tag } from "@/src/ui";
import { Screen } from "@/src/shell/Screen";
import { useApi } from "@/src/shell/Shell";
import { activePitches, artFor, categoryLabel, pitchMeta } from "../logic/huddle";
import { inJoinAndPitch, isGoingOutPlace, joinAndPitchLine, pitchLimitLine } from "../logic/flow";
import { isOpen, money } from "../logic/rules";
import type { Pitch, PlaceCard } from "../logic/types";
import { usePlan, type PlanBundle, type UsePlan } from "../data/usePlan";
import { CantMakeIt, NoteLine, PlanFrame, PlanHeader, Row, SectionLabel, nameOf, useBack } from "../ui/parts";
import { useReasons } from "../ui/reasons";
import { planTitle } from "./Plans";
import { RowsSkeleton } from "../ui/skeletons";

export function PlanPitchScreen() {
  const { planId, placeId } = useLocalSearchParams<{ planId: string; placeId?: string }>();
  const q = usePlan(planId);
  return (
    <PlanFrame q={q} back={`/plan/${planId}`} title="Pitch a spot" testID="plan-pitch">
      {(d) => <PitchScreen q={q} d={d} placeId={placeId} />}
    </PlanFrame>
  );
}

function PitchScreen({ q, d, placeId }: { q: UsePlan; d: PlanBundle; placeId?: string }) {
  const api = useApi();
  const router = useRouter();
  const back = useBack(`/plan/${d.plan.id}`);
  const plan = d.plan;
  const open = isOpen(plan.status);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ term: string; places: PlaceCard[] } | null>(null);
  const term = query.trim();
  // Going-out places only: an everyday place (a shop, a clinic) is never offered to pitch (F12).
  const searching = term.length >= 2 && found?.term !== term;
  // While a new word is looked up the last results stay, dimmed, so the list does not jump (M9-04).
  const results = term.length >= 2 && found ? found.places.filter(isGoingOutPlace) : null;
  // The tap shows at once (M8-04): places being pitched, pitches being taken back, and the one that just landed.
  const [adding, setAdding] = useState<PlaceCard[]>([]);
  const [removing, setRemoving] = useState<ReadonlySet<string>>(new Set());
  const [landed, setLanded] = useState<string | null>(null);
  const play = useHaptics();
  const [warning, setWarning] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const why = useReasons();
  const [linked, setLinked] = useState<PlaceCard | null>(null);
  const active = activePitches(d.pitches);
  const pool = active.filter((p) => !removing.has(p.id));
  const tillyPicks = pool.filter((p) => p.byTilly);
  const inList = new Set(pool.map((p) => p.placeId).filter(Boolean));
  // Being taken back: the same place can't be pitched until that is answered.
  const leaving = new Set(active.filter((p) => removing.has(p.id)).map((p) => p.placeId));
  const pending = adding.filter((p) => !inList.has(p.id));
  const pitched = new Set([...inList, ...pending.map((p) => p.id)]);
  const names = useMemo(() => new Map(plan.members.map((m) => [m.userId, nameOf(m)])), [plan.members]);
  const allowance = plan.pitchAllowance;
  const allGone = allGoneText(plan, d.pitches);

  // A place sent from its own page ("Pitch into a live plan").
  useEffect(() => {
    if (!placeId) return;
    api.call("getPlace", { params: { placeId } }).then((r) => setLinked(r.place)).catch(() => undefined);
  }, [api, placeId]);

  useEffect(() => {
    if (term.length < 2) return;
    const t = setTimeout(() => {
      api
        .call("searchPlaces", { query: { q: term, limit: 10, ...(plan.cityId ? { cityId: plan.cityId } : {}) } })
        .then((r) => setFound({ term, places: r.places }))
        .catch((e) => {
          setFound({ term, places: [] });
          setErr(messageFor(e));
        });
    }, 300);
    return () => clearTimeout(t);
  }, [api, term, plan.cityId]);

  const pitch = async (p: PlaceCard, source: "search" | "feed" = "search") => {
    if (pitched.has(p.id) || leaving.has(p.id)) return;
    setAdding((a) => [...a, p]);
    setErr(null);
    why.clear();
    setWarning(null);
    setInfo(null);
    const about = `pitch:${p.id}`;
    // No limit: "Adding…" says by itself that it is still on its way.
    const asked = await q.ask({
      about, lost: `${p.name} wasn't pitched.`, unsure: `We couldn't check if ${p.name} was pitched.`, noLimit: true,
      held: (b) => activePitches(b.pitches).some((x) => x.placeId === p.id && x.mine),
      onHeld: () => why.takeBack(about),
    }, () => api.call("createPitch", { params: { planId: plan.id }, body: { placeId: p.id, source } }));
    if (asked.ok) {
      const r = asked.value;
      if (r) {
        setWarning(r.warning);
        if (r.replacedPitchId) setInfo(plan.loop ? "The list was full, so this took another spot's place." : "The pool was full, so this replaced your oldest pitch.");
        q.patch((b) => ({ ...b, pitches: [...b.pitches.filter((x) => x.id !== r.pitch.id && x.id !== r.replacedPitchId), r.pitch] }));
        setLanded(r.pitch.id);
      }
      // "Pitch it" is the filled button, which already tapped at the press.
      if (source === "search") play("light");
      // A new word typed since the tap stays.
      setQuery((now) => (now === query ? "" : now));
      setLinked(null);
      await q.settle();
    } else if (asked.here) {
      const m = asked.message;
      why.say(about, { ...asked, message: /used all your pitches|pitch_limit/i.test(m) ? pitchLimitLine(allowance.limit) : m });
      play("error");
    }
    setAdding((a) => a.filter((x) => x.id !== p.id));
  };
  const undo = async (p: Pitch) => {
    setRemoving((s) => new Set(s).add(p.id));
    setErr(null);
    why.clear();
    const about = `undo:${p.id}`;
    const name = p.target?.name ?? "Your pitch";
    const r = await q.ask({
      about, lost: `${name} is still in the plan.`, unsure: `We couldn't check if ${name} was taken back.`,
      held: (b) => !activePitches(b.pitches).some((x) => x.id === p.id),
      onHeld: () => why.takeBack(about),
    }, () => api.call("withdrawPitch", { params: { planId: plan.id, pitchId: p.id } }));
    if (r.ok) {
      q.patch((b) => ({ ...b, pitches: b.pitches.filter((x) => x.id !== p.id) }));
      setWarning(null);
      await q.settle();
    } else if (r.here) {
      why.say(about, r);
      play("error");
    }
    setRemoving((s) => new Set([...s].filter((x) => x !== p.id)));
  };

  const by = (p: Pitch) => (p.byTilly ? "Tilly" : p.mine ? "you" : p.pitchedBy ? names.get(p.pitchedBy) ?? "someone" : "the crew");
  // The count moves with the tap too; the server's number replaces it when it lands.
  const left = Math.max(0, allowance.left - pending.length + active.filter((p) => removing.has(p.id) && p.mine).length);
  const used = Math.max(0, allowance.limit - left);

  // What a pitch says back has one place, above the button, so the results under your thumb do not move (M9-04).
  const bottom = (
    <View style={{ gap: 8 }}>
      {warning ? <View testID="pitch-warning"><Notice tone="warning">{`${warning} Only you see this. Keep it or swap it.`}</Notice></View> : null}
      {info ? <Notice tone="plain">{info}</Notice> : null}
      {err ? <Notice tone="error">{err}</Notice> : null}
      {why.text ? <Notice tone="error">{why.text}</Notice> : null}
      <Button full icon="hand-fist" disabled={pool.length === 0} onPress={() => router.push(`/plan/${plan.id}/vote` as never)} testID="pitch-to-huddle">Go to the Huddle</Button>
    </View>
  );

  return (
    <Screen testID="plan-pitch" bottom={bottom}>
      <PlanHeader title={planTitle(plan)} sub="Pitch a spot" onBack={back} right={open && plan.deadline ? <Countdown to={new Date(plan.deadline)} /> : null} />
      <NoteLine q={q} />
      {!open ? <Notice tone="plain">Pitching is closed for this plan.</Notice> : (
        <>
          {allGone ? <View style={{ marginBottom: 12 }} testID="all-gone"><Notice tone="plain">{allGone}</Notice></View> : null}
          <Card flat style={{ padding: 14 }}>
            {plan.loop ? (
              // The group loop: the organiser fills one shared list, everyone else suggests one spot.
              <View testID="pitch-left">
                <Text variant="label">{left === 0 ? "No pitches left" : `${left} pitch${left === 1 ? "" : "es"} left`}</Text>
                <Text variant="caption" color="muted">
                  {plan.myRole === "organiser" ? `The list takes ${allowance.limit} spots.` : allowance.limit === 0 ? "The organiser adds the spots." : "Everyone can suggest one. Make it count."}
                </Text>
              </View>
            ) : (
              <PitchCounter used={pending.length || removing.size ? used : allowance.used} total={allowance.limit} />
            )}
          </Card>
          {inJoinAndPitch(plan) ? <View style={{ marginTop: 12 }} testID="pitch-join"><Notice tone="dusk" icon="clock">{joinAndPitchLine(plan)}</Notice></View> : null}
          {left === 0 && !plan.loop ? <View style={{ marginTop: 12 }} testID="pitch-full"><Notice tone="plain">{pitchLimitLine(allowance.limit)}</Notice></View> : null}
          {left === 0 && plan.loop && plan.myRole !== "organiser" ? <View style={{ marginTop: 12 }} testID="pitch-full"><Notice tone="plain">{pitchLimitLine(allowance.limit)}</Notice></View> : null}
          {linked && !inList.has(linked.id) ? (
            <Card style={{ padding: 14, marginTop: 12 }}>
              <Text variant="label">{`Pitch ${linked.name}?`}</Text>
              <Text variant="caption" color="muted">{categoryLabel(linked.category)}</Text>
              <Button size="sm" style={{ marginTop: 10 }} disabled={left === 0 || pitched.has(linked.id) || leaving.has(linked.id)} onPress={() => void pitch(linked, "feed")}>{pitched.has(linked.id) ? "Adding…" : "Pitch it"}</Button>
            </Card>
          ) : null}
          <View style={{ marginTop: 14 }}>
            <TextField label="Search a place to pitch" hideLabel icon="magnifying-glass" value={query} onChangeText={setQuery} placeholder="Search a place to pitch" autoCorrect={false} testID="pitch-search" />
          </View>
          {searching && !results?.length ? <RowsSkeleton label="Searching" testID="search-skeleton" /> : null}
          {results && results.length === 0 && !searching ? <Text variant="body" color="text-2" style={{ marginTop: 10 }}>Nothing matches that. Try another name.</Text> : null}
          <View aria-busy={searching} style={searching ? { opacity: 0.5 } : undefined} testID="results">
          {(results ?? []).map((p) => {
            const art = artFor(p.category, p.id);
            const price = money(p.pricePerHeadMinor, p.currency);
            return (
              <Row key={p.id} testID={`result-${p.id}`}
                left={<Illustration kind={art.kind} variant={art.variant} style={{ width: 48, height: 48, borderRadius: 12 }} />}
                title={p.name} detail={[categoryLabel(p.category), price ? `${price} a head` : null].filter(Boolean).join(" · ")}
                right={pitched.has(p.id) ? <Text variant="caption" color="muted">{inList.has(p.id) ? "Pitched" : "Adding…"}</Text> : <Button size="xs" variant="secondary" icon="plus" iconWeight="bold" disabled={left === 0 || leaving.has(p.id)} onPress={() => void pitch(p)} label={`Pitch ${p.name}`}>Pitch</Button>} />
            );
          })}
          </View>
        </>
      )}

      {tillyPicks.length ? (
        <View style={{ marginTop: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TillyAvatar size={24} label={null} />
            <Text variant="title-3" heading>Tilly's picks for your crew</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 10 }}>
            {tillyPicks.map((p) => {
              const art = artFor(p.target?.category, p.id);
              return (
                <Card key={p.id} width={250} style={{ overflow: "hidden" }}>
                  <Illustration kind={art.kind} variant={art.variant} style={{ height: 100 }} topLeft={<Tag kind="tilly">{"Tilly's pick"}</Tag>} />
                  <View style={{ padding: 12 }}>
                    <Text variant="label">{p.target?.name ?? "No longer listed"}</Text>
                    <Text variant="caption" color="muted" lines={2}>{p.reason ?? pitchMeta(p)}</Text>
                    {p.tableStatus ? <Text variant="caption" color="text-2">{TABLE_STATUS_TEXT[p.tableStatus]}</Text> : null}
                  </View>
                </Card>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <SectionLabel>{`Pitched so far · ${pool.length + pending.length}`}</SectionLabel>
      {pool.length + pending.length === 0 ? <Text variant="body" color="text-2">Blank slate. Pitch the first spot.</Text> : null}
      {pool.map((p) => {
        const art = artFor(p.target?.category, p.id);
        const row = (
          <Row key={p.id} testID={`pitch-${p.id}`}
            left={<Illustration kind={art.kind} variant={art.variant} style={{ width: 48, height: 48, borderRadius: 12 }} />}
            title={p.target?.name ?? "No longer listed"}
            detail={[p.flags.length ? p.flags[0] : `Pitched by ${by(p)}`, p.tableStatus && TABLE_STATUS_TEXT[p.tableStatus]].filter(Boolean).join(" · ")}
            detailTone={p.flags.length ? "warning" : "muted"}
            right={p.mine && open ? <Button size="xs" variant="ghost" onPress={() => void undo(p)} label={`Take back ${p.target?.name ?? "this pitch"}`}>Undo</Button> : null} />
        );
        // The one just pitched settles into the list.
        return p.id === landed ? <Appear key={p.id} testID="pitch-landed">{row}</Appear> : row;
      })}
      {pending.map((p) => {
        const art = artFor(p.category, p.id);
        return <Row key={p.id} testID={`adding-${p.id}`} left={<Illustration kind={art.kind} variant={art.variant} style={{ width: 48, height: 48, borderRadius: 12 }} />} title={p.name} detail="Adding…" />;
      })}
      <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
    </Screen>
  );
}
