/** Pitch (screen 26): the counter, search inside the plan, Tilly's picks, and what's pitched so far. */
import { allGoneText, TABLE_STATUS_TEXT } from "@tonightly/contracts";
import { Badge, Button, Card, Countdown, Illustration, Notice, PitchCounter, Text, TextField, TillyAvatar } from "@tonightly/ui-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useApi } from "@/src/shell/Shell";
import { activePitches, artFor, categoryLabel, pitchMeta } from "../logic/huddle";
import { inJoinAndPitch, isGoingOutPlace, joinAndPitchLine, pitchLimitLine } from "../logic/flow";
import { isOpen, money } from "../logic/rules";
import type { Pitch, PlaceCard } from "../logic/types";
import { usePlan, type PlanBundle, type UsePlan } from "../data/usePlan";
import { CantMakeIt, PlanFrame, PlanHeader, Row, SectionLabel, nameOf, useBack } from "../ui/parts";
import { planTitle } from "./Plans";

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
  const results = term.length >= 2 && found?.term === term ? found.places.filter(isGoingOutPlace) : null;
  const searching = term.length >= 2 && found?.term !== term;
  const [busy, setBusy] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [linked, setLinked] = useState<PlaceCard | null>(null);
  const pool = activePitches(d.pitches);
  const tillyPicks = pool.filter((p) => p.byTilly);
  const pitched = new Set(pool.map((p) => p.placeId).filter(Boolean));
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
    setBusy(p.id);
    setErr(null);
    setWarning(null);
    setInfo(null);
    try {
      const r = await api.call("createPitch", { params: { planId: plan.id }, body: { placeId: p.id, source } });
      setWarning(r.warning);
      if (r.replacedPitchId) setInfo(plan.loop ? "The list was full, so this took another spot's place." : "The pool was full, so this replaced your oldest pitch.");
      setQuery("");
      setLinked(null);
      await q.refresh();
    } catch (e) {
      const m = messageFor(e);
      setErr(/used all your pitches|pitch_limit/i.test(m) ? pitchLimitLine(allowance.limit) : m);
    } finally {
      setBusy(null);
    }
  };
  const undo = async (p: Pitch) => {
    setBusy(p.id);
    try {
      await api.call("withdrawPitch", { params: { planId: plan.id, pitchId: p.id } });
      setWarning(null);
      await q.refresh();
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setBusy(null);
    }
  };

  const by = (p: Pitch) => (p.byTilly ? "Tilly" : p.mine ? "you" : p.pitchedBy ? names.get(p.pitchedBy) ?? "someone" : "the crew");
  const left = allowance.left;

  return (
    <Screen testID="plan-pitch" bottom={<Button full icon="hand-fist" disabled={pool.length === 0} onPress={() => router.push(`/plan/${plan.id}/vote` as never)} testID="pitch-to-huddle">Go to the Huddle</Button>}>
      <PlanHeader title={planTitle(plan)} sub="Pitch a spot" onBack={back} right={open && plan.deadline ? <Countdown to={new Date(plan.deadline)} /> : null} />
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
              <PitchCounter used={allowance.used} total={allowance.limit} />
            )}
          </Card>
          {inJoinAndPitch(plan) ? <View style={{ marginTop: 12 }} testID="pitch-join"><Notice tone="dusk" icon="clock">{joinAndPitchLine(plan)}</Notice></View> : null}
          {left === 0 && !plan.loop ? <View style={{ marginTop: 12 }} testID="pitch-full"><Notice tone="plain">{pitchLimitLine(allowance.limit)}</Notice></View> : null}
          {left === 0 && plan.loop && plan.myRole !== "organiser" ? <View style={{ marginTop: 12 }} testID="pitch-full"><Notice tone="plain">{pitchLimitLine(allowance.limit)}</Notice></View> : null}
          {warning ? <View style={{ marginTop: 12 }} testID="pitch-warning"><Notice tone="warning">{`${warning} Only you see this. Keep it or swap it.`}</Notice></View> : null}
          {info ? <View style={{ marginTop: 12 }}><Notice tone="plain">{info}</Notice></View> : null}
          {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}
          {linked && !pitched.has(linked.id) ? (
            <Card style={{ padding: 14, marginTop: 12 }}>
              <Text variant="label">{`Pitch ${linked.name}?`}</Text>
              <Text variant="caption" color="muted">{categoryLabel(linked.category)}</Text>
              <Button size="sm" style={{ marginTop: 10 }} disabled={left === 0} loading={busy === linked.id} onPress={() => void pitch(linked, "feed")}>Pitch it</Button>
            </Card>
          ) : null}
          <View style={{ marginTop: 14 }}>
            <TextField label="Search a place to pitch" hideLabel icon="magnifying-glass" value={query} onChangeText={setQuery} placeholder="Search a place to pitch" autoCorrect={false} testID="pitch-search" />
          </View>
          {searching ? <Text variant="caption" color="muted" style={{ marginTop: 8 }}>Searching…</Text> : null}
          {results && results.length === 0 && !searching ? <Text variant="body" color="text-2" style={{ marginTop: 10 }}>Nothing matches that. Try another name.</Text> : null}
          {(results ?? []).map((p) => {
            const art = artFor(p.category, p.id);
            const price = money(p.pricePerHeadMinor, p.currency);
            return (
              <Row key={p.id} testID={`result-${p.id}`}
                left={<Illustration kind={art.kind} variant={art.variant} style={{ width: 48, height: 48, borderRadius: 12 }} />}
                title={p.name} detail={[categoryLabel(p.category), price ? `${price} a head` : null].filter(Boolean).join(" · ")}
                right={pitched.has(p.id) ? <Text variant="caption" color="muted">Pitched</Text> : <Button size="xs" variant="secondary" icon="plus" iconWeight="bold" disabled={left === 0} loading={busy === p.id} onPress={() => void pitch(p)} label={`Pitch ${p.name}`}>Pitch</Button>} />
            );
          })}
        </>
      )}

      {tillyPicks.length || plan.settings.tillyPicks ? (
        <View style={{ marginTop: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TillyAvatar size={24} label={null} />
            <Text variant="title-3" heading>Tilly's picks for your crew</Text>
          </View>
          {tillyPicks.length === 0 ? (
            <Text variant="caption" color="muted" style={{ marginTop: 6 }}>Tilly adds up to 3 picks that fit everyone, once the time is set.</Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 10 }}>
              {tillyPicks.map((p) => {
                const art = artFor(p.target?.category, p.id);
                return (
                  <Card key={p.id} width={250} style={{ overflow: "hidden" }}>
                    <Illustration kind={art.kind} variant={art.variant} style={{ height: 100 }} topLeft={<Badge tone="glow" icon="sparkle">Tilly's pick</Badge>} />
                    <View style={{ padding: 12 }}>
                      <Text variant="label">{p.target?.name ?? "No longer listed"}</Text>
                      <Text variant="caption" color="muted" lines={2}>{p.reason ?? pitchMeta(p)}</Text>
                      {p.tableStatus ? <Text variant="caption" color="text-2">{TABLE_STATUS_TEXT[p.tableStatus]}</Text> : null}
                    </View>
                  </Card>
                );
              })}
            </ScrollView>
          )}
        </View>
      ) : null}

      <SectionLabel>{`Pitched so far · ${pool.length}`}</SectionLabel>
      {pool.length === 0 ? <Text variant="body" color="text-2">Blank slate. Pitch the first spot.</Text> : null}
      {pool.map((p) => {
        const art = artFor(p.target?.category, p.id);
        return (
          <Row key={p.id} testID={`pitch-${p.id}`}
            left={<Illustration kind={art.kind} variant={art.variant} style={{ width: 48, height: 48, borderRadius: 12 }} />}
            title={p.target?.name ?? "No longer listed"}
            detail={[p.flags.length ? p.flags[0] : `Pitched by ${by(p)}`, p.tableStatus && TABLE_STATUS_TEXT[p.tableStatus]].filter(Boolean).join(" · ")}
            detailTone={p.flags.length ? "warning" : "muted"}
            right={p.mine && open ? <Button size="xs" variant="ghost" loading={busy === p.id} onPress={() => void undo(p)} label={`Take back ${p.target?.name ?? "this pitch"}`}>Undo</Button> : null} />
        );
      })}
      <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
    </Screen>
  );
}
