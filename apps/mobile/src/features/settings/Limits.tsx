/**
 * Spending and travel: the most this person will spend each and the areas they can't travel to, as first
 * asked in sign-up. Both are on the account and count as hard limits in every plan, unless the person says
 * otherwise for that plan. Not health or belief facts, so saving them needs no C-SEN yes; turning health facts
 * off still clears the whole record, these too.
 */
import { useState } from "react";
import { View } from "react-native";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useApi } from "@/src/shell/Shell";
import { useLoad } from "../me/data/load";
import { useOnce } from "../me/data/once";
import { Button, Chip, Notice, space, Text } from "../me/kit";
import { LoadError, Loading, PageHeader } from "../me/ui";
import { AVOID_AREAS, SPEND_CAPS, toggle } from "../onboarding/model";

export function LimitsPage() {
  const api = useApi();
  const saved = useLoad(async () => {
    const [{ sensitive }, { areas }] = await Promise.all([api.call("getMySensitive"), api.call("listAreas", { query: { city: "nairobi" } })]);
    return { cap: sensitive?.maxSpendMinor ?? null, currency: sensitive?.currency ?? "KES", avoid: sensitive?.cantTravelAreaIds ?? [], areas };
  }, "limits");
  // Kept with the load it started from: another person's load, or a fresh one, starts from its own answers.
  const [edit, setEdit] = useState<{ from: typeof saved.data; cap: number | null; avoid: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const once = useOnce();
  const d = saved.data;
  if (!d) return <Screen testID="settings-limits-page"><PageHeader title="Spending and travel" />{saved.error ? <LoadError message={saved.error} onRetry={() => void saved.reload()} /> : <Loading shape="form" rows={2} />}</Screen>;

  const now = edit?.from === d ? edit : { from: d, cap: d.cap, avoid: d.avoid };
  const change = (p: Partial<{ cap: number | null; avoid: string[] }>) => {
    setNote(null);
    setEdit({ ...now, ...p });
  };
  const caps: Array<{ label: string; minor: number | null }> = SPEND_CAPS.map((s) => ({ label: s.cap === null ? s.label : `KSh ${s.label}`, minor: s.cap === null ? null : s.cap * 100 }));
  // A limit set somewhere else, at an amount this page does not offer: shown as it is.
  if (d.cap !== null && (d.currency !== "KES" || !caps.some((c) => c.minor === d.cap))) caps.unshift({ label: `${d.currency === "KES" ? "KSh" : d.currency} ${(d.cap / 100).toLocaleString("en-KE")}`, minor: d.cap });
  const areas = d.areas.filter((a) => AVOID_AREAS.some((x) => x.slug === a.slug) || d.avoid.includes(a.id));

  const save = () => once(async () => {
    setBusy(true);
    setNote(null);
    try {
      const newCap = now.cap !== d.cap;
      await api.call("putMySensitive", { body: { ...(newCap ? { maxSpendMinor: now.cap, ...(now.cap === null ? {} : { currency: "KES" }) } : {}), cantTravelAreaIds: now.avoid } });
      saved.setData((x) => (x ? { ...x, cap: now.cap, currency: newCap && now.cap !== null ? "KES" : x.currency, avoid: now.avoid } : x));
      setNote({ tone: "success", text: "Saved." });
    } catch (e) {
      setNote({ tone: "error", text: messageFor(e) });
    } finally {
      setBusy(false);
    }
  });

  return (
    <Screen testID="settings-limits-page" bottom={<Button full loading={busy} onPress={() => void save()} testID="limits-save">Save</Button>}>
      <PageHeader title="Spending and travel" />
      <Text variant="body" color="text-2">We leave out places we know don't fit, in every plan. You can change this for one plan inside it. Other people never see who set a limit.</Text>
      <Text variant="label" style={{ marginTop: space[5], marginBottom: space[2] }}>Most I'll spend each</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }} role="radiogroup" aria-label="Most I'll spend each">
        {caps.map((c) => <Chip key={c.label} selected={now.cap === c.minor} onPress={() => change({ cap: c.minor })}>{c.label}</Chip>)}
      </View>
      <Text variant="label" style={{ marginTop: space[5], marginBottom: space[2] }}>Can't travel to</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        {areas.map((a) => <Chip key={a.id} selectedLook="soft" selected={now.avoid.includes(a.id)} onPress={() => change({ avoid: toggle(now.avoid, a.id) })}>{a.name}</Chip>)}
        <Chip selectedLook="soft" selected={now.avoid.length === 0} onPress={() => change({ avoid: [] })}>Anywhere is fine</Chip>
      </View>
      {note ? <View style={{ marginTop: space[3] }}><Notice tone={note.tone}>{note.text}</Notice></View> : null}
    </Screen>
  );
}
