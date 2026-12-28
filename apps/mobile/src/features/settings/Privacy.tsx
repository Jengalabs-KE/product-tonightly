/**
 * Privacy (docs/product/11 screen 45; docs/product/12 L2 to L4; docs/legal/07 rule 7): who sees
 * your visits, Takes and plans; every consent with one-tap withdrawal; allergies, diet and faith
 * (edit or delete all at once); blocked people; signed-in phones.
 */
import { Button, Chip, Notice, Sheet, space, Text, Toggle } from "../me/kit";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { notSaved, sayError as messageFor } from "@/src/features/me/data/say";
import { STILL_SENDING, useSends } from "@/src/features/me/data/sends";
import { accountClient } from "@/src/shell/api";
import { PLATFORM } from "@/src/shell/config";
import { answerConsent } from "@/src/shell/consent";
import { C_SEN } from "@/src/shell/consents";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useShell } from "@/src/shell/Shell";
import { ALLERGENS, DIETS, foodFacts, sameFood, sensitiveBody, toggle, type FoodFacts } from "../onboarding/model";
import { AllergenTile, Checkbox } from "../onboarding/parts";
import { isFoodChanged } from "../onboarding/save";
import { useB17 } from "../me/data/client";
import { useLoad } from "../me/data/load";
import { useOnce } from "../me/data/once";
import { ago, LoadError, Loading, nameOf, PageHeader, Row, Section } from "../me/ui";
import { ConsentAsk, recordAnswer } from "./ConsentAsk";
import { ASKS, latestConsents, ON_AGAIN, ON_ELSEWHERE, OPENS_SOON, plansy, SETTINGS_LINES, type ConsentType } from "./consents";
import { CrewNotTold, useLeaving } from "./leaving";
import { phonePushSwitch, turnOnPush, type PushSwitch } from "./pushSwitch";

type Audience = "everyone" | "friends" | "only_me";
const AUDIENCE: Array<{ value: Audience; label: string }> = [
  { value: "everyone", label: "Everyone" },
  { value: "friends", label: "Friends" },
  { value: "only_me", label: "Only me" },
];
const FIELDS: Array<{ key: "visits" | "takes" | "plans"; label: string; detail: string }> = [
  { key: "takes", label: "My Takes", detail: "Takes always count towards a place's rating." },
  { key: "visits", label: "Places I've been", detail: "The \"went to\" cards in friends' Seen." },
  { key: "plans", label: "My plans", detail: "Never the private answers: those stay yours." },
];

type PrivacyPatch = Partial<{ visits: Audience; takes: Audience; plans: Audience; hideFromSearch: boolean }>;

export function PrivacyPage() {
  const api = useApi();
  const profile = useLoad(() => api.call("getMyProfile"), "my-profile");
  const [error, setError] = useState<string | null>(null);
  // A choice shows at once; each answer is the whole profile, so the saves go one at a time.
  const sends = useSends<unknown>("privacy");
  const saved = profile.data?.privacy;
  const p = saved && { ...saved, ...Object.fromEntries(sends.wanted) as PrivacyPatch };

  const set = (patch: PrivacyPatch) => {
    const [field, value] = Object.entries(patch)[0]!;
    setError(null);
    void sends.send(field, value, () => api.call("updateMyProfile", { body: { privacy: patch } }), {
      queue: "profile",
      ok: (next) => profile.write(() => next),
      fail: (e) => setError(notSaved(e)),
    });
  };

  return (
    <Screen testID="settings-privacy-page"
      bottom={error || sends.slow ? (
        <View style={{ gap: space[2] }}>
          {error ? <Notice tone="error">{error}</Notice> : null}
          {sends.slow ? <Text variant="footnote" color="muted">{STILL_SENDING}</Text> : null}
        </View>
      ) : undefined}>
      <PageHeader title="Who sees what" />
      {profile.loading ? <Loading /> : profile.error || !p ? <LoadError message={profile.error ?? "We couldn't load your privacy settings."} onRetry={() => void profile.reload()} /> : (
        <View>
          <Text variant="body" color="text-2">"Friends" means people you follow who follow you back.</Text>
          {FIELDS.map((f) => (
            <Section key={f.key} title={f.label} footer={f.detail}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], paddingVertical: space[3] }} role="radiogroup" aria-label={f.label}>
                {AUDIENCE.map((a) => (
                  <Chip key={a.value} size="sm" selected={p[f.key] === a.value} onPress={() => set({ [f.key]: a.value })}>{a.label}</Chip>
                ))}
              </View>
            </Section>
          ))}
          <Section title="Finding me">
            <View style={{ paddingVertical: space[2] }}>
              <Toggle checked={!p.hideFromSearch} onChange={(v) => set({ hideFromSearch: !v })}
                label="Show me in search and friend suggestions" description={p.hideFromSearch ? "Hidden: people find you only by a plan link." : "People can find you by name."} />
            </View>
          </Section>
        </View>
      )}
    </Screen>
  );
}

export function PermissionsPage({ push = phonePushSwitch }: { push?: PushSwitch } = {}) {
  const api = useApi();
  const { kv, session } = useShell();
  const analytics = useAnalytics();
  const consents = useLoad(() => api.call("listConsents"), "consents");
  const [ask, setAsk] = useState<ConsentType | null>(null);
  const once = useOnce();
  const [askNote, setAskNote] = useState<{ tone: "plain" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState<string | null>(null);
  const latest = latestConsents(consents.data?.consents ?? []);
  /** Withdrawals on their way. */
  const sends = useSends("permissions");

  const turnOff = (type: ConsentType) => {
    const row = latest.get(type);
    if (!row || sends.wanted.has(type)) return;
    setError(null);
    setAgain(null);
    void sends.send(type, false, async () => {
      try {
        // A withdrawal is its own row, against the words that were agreed to (rule 7).
        await api.call("recordConsent", { body: { type, granted: false, wordingVersion: row.wordingVersion, surface: `${PLATFORM}.settings` } });
        analytics.track("consent_declined", { type });
      } finally {
        await consents.reload();
      }
    }, { queue: "consent", fail: (e) => setError(`We couldn't confirm that was saved. ${messageFor(e)}`) });
  };
  const answer = (yes: boolean) => once(async () => {
    const words = ask ? ASKS[ask] : undefined;
    const userId = session.accountId();
    if (!words || !userId) return;
    const wasNo = latest.get(words.type)?.granted === false;
    setBusy(words.type);
    setAskNote(null);
    try {
      await recordAnswer({ api: accountClient(session, api, userId), analytics }, words, yes, "settings");
      // The yes is nothing without the phone's own: ask it now, after ours (docs/legal/07 rule 6).
      if (yes && words.type === "notifications") await turnOnPush({ api, session, kv, userId }, push);
      await consents.reload();
      // After a No, say what still works (rule 4); after a Yes, close.
      if (yes && wasNo) setAgain(ON_AGAIN[words.type] ?? null);
      if (yes || !words.ifNo) setAsk(null);
      else setAskNote({ tone: "plain", text: words.ifNo });
    } catch (e) {
      setAskNote({ tone: "error", text: messageFor(e) });
    } finally {
      setBusy(null);
    }
  });

  return (
    <Screen testID="settings-permissions-page">
      <PageHeader title="Permissions" />
      {consents.loading ? <Loading /> : consents.error ? <LoadError message={consents.error} onRetry={() => void consents.reload()} /> : (
        <View>
          <Text variant="body" color="text-2">Turn any of these off in one tap. It takes effect at once. Saying no never stops the rest of the app working.</Text>
          <Section>
            {SETTINGS_LINES.map((l, i) => {
              const row = latest.get(l.type);
              const on = row?.granted === true;
              const soon = on ? undefined : OPENS_SOON[l.type];
              const canAsk = !!ASKS[l.type] && !soon;
              return (
                <Row key={l.type} label={l.label} detail={on && l.offNote ? `${l.line} ${l.offNote}` : soon ? `${l.line} ${soon}` : row && !on && !canAsk ? `${l.line} ${ON_ELSEWHERE}` : l.line} last={i === SETTINGS_LINES.length - 1} testID={`perm-${l.type}`}
                  right={sends.wanted.has(l.type) ? <Text variant="caption" color="muted">Off. Saving…</Text> : on ? (
                    <Button size="xs" variant="secondary" label={`Turn off ${l.label}`} onPress={() => turnOff(l.type)} testID={`perm-${l.type}-off`}>Turn off</Button>
                  ) : canAsk ? (
                    <Button size="xs" variant="secondary" label={`Turn on ${l.label}`} onPress={() => { setAskNote(null); setAgain(null); setAsk(l.type); }} testID={`perm-${l.type}-on`}>Turn on</Button>
                  ) : <Text variant="caption" color="muted">{soon ? "Opens soon" : "Off"}</Text>} />
              );
            })}
          </Section>
          <Text variant="caption" color="muted" style={{ marginTop: space[3] }}>
            Your phone has its own switches for location, contacts, microphone and notifications too. If you turn one on here, the phone asks once.
          </Text>
          {again ? <View style={{ marginTop: space[3] }} testID="perm-again"><Notice tone="plain">{again}</Notice></View> : null}
          {error ? <View style={{ marginTop: space[3] }}><Notice tone="error">{error}</Notice></View> : null}
        </View>
      )}
      <Sheet open={!!ask} title="Turn on" onClose={() => setAsk(null)}>
        {askNote ? <View style={{ marginBottom: space[3] }}><Notice tone={askNote.tone}>{askNote.text}</Notice></View> : null}
        {ask && ASKS[ask] && !(askNote && askNote.tone === "plain") ? <ConsentAsk words={ASKS[ask]!} icon={ask === "location" ? "navigation-arrow" : ask === "notifications" ? "bell" : "sparkle"} busy={busy !== null} onAnswer={(y) => void answer(y)} /> : null}
      </Sheet>
    </Screen>
  );
}

/**
 * Turning health facts back on from Privacy and consents (pb6): the form opens at once, with whatever is
 * still saved ticked (nothing, after a withdrawal), behind the C-SEN words and their separate tick. Nothing is saved until Save.
 */
export function FoodOnPage() {
  return <FoodPage start="edit" />;
}

/** Allergies, diet and faith (C-SEN): edit with the separate tick, or delete everything at once. */
export function FoodPage({ start }: { start?: "edit" } = {}) {
  const api = useApi();
  const { session } = useShell();
  const analytics = useAnalytics();
  const sen = plansy(C_SEN);
  const sensitive = useLoad(() => api.call("getMySensitive"), "sensitive");
  const consents = useLoad(() => api.call("listConsents"), "consents");
  const senRow = latestConsents(consents.data?.consents ?? []).get("sensitive_profile");
  const agreed = senRow?.granted === true;
  const [edit, setEdit] = useState<{ diet: string[]; allergies: string[]; was: FoodFacts } | null>(null);
  const [started, setStarted] = useState(start !== "edit");
  const [tick, setTick] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const once = useOnce();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const s = sensitive.data?.sensitive ?? null;
  const current = { diet: [...(s?.diet ?? []), ...(s?.faithRules ?? [])], allergies: s?.allergies ?? [], was: foodFacts(s) };
  const label = (k: string) => DIETS.find((d) => d.key === k)?.label ?? ALLERGENS.find((a) => a.key === k)?.label ?? k.replace(/_/g, " ");

  const save = () => once(async () => {
    const userId = session.accountId();
    if (!edit || !userId) return;
    // The yes and the details belong to the account that tapped Save.
    const mine = accountClient(session, api, userId);
    setBusy(true);
    setNote(null);
    try {
      if (!agreed) await answerConsent({ api: mine, analytics, surface: `${PLATFORM}.settings` }, C_SEN, true);
      await mine.call("putMySensitive", { body: { ...sensitiveBody(edit), was: edit.was } });
      setEdit(null);
      setTick(false);
      await Promise.all([sensitive.reload(), consents.reload()]);
      setNote({ tone: "success", text: "Saved. We'll filter places with this." });
    } catch (e) {
      // The yes may be on record even if the save failed: reload, so a retry does not record it twice.
      await consents.reload();
      if (isFoodChanged(e)) {
        // Changed on another device since this page read it: show that first, so nothing saved there is lost.
        setEdit(null);
        const now = await mine.call("getMySensitive").catch(() => null);
        await sensitive.reload();
        // The save before this one had no answer, and was kept.
        if (now && sameFood(foodFacts(now.sensitive), sensitiveBody(edit))) {
          setTick(false);
          setNote({ tone: "success", text: "Saved. We'll filter places with this." });
          return;
        }
        setNote({ tone: "error", text: "Your food details changed somewhere else, so this wasn't saved. Here is what is saved now. Tap Edit to change it." });
        return;
      }
      setNote({ tone: "error", text: messageFor(e) });
    } finally {
      setBusy(false);
    }
  });
  const deleteAll = async () => {
    setBusy(true);
    try {
      // Withdrawing C-SEN deletes the saved details at once (B09).
      // The withdrawal is recorded against the words that were agreed to (rule 7).
      await api.call("recordConsent", { body: { type: "sensitive_profile", granted: false, wordingVersion: senRow?.wordingVersion ?? C_SEN.version, surface: `${PLATFORM}.settings` } });
      analytics.track("consent_declined", { type: "sensitive_profile" });
      setConfirm(false);
      await Promise.all([sensitive.reload(), consents.reload()]);
      setNote({ tone: "success", text: "Deleted. Nothing about your food is kept." });
    } catch (e) {
      setNote({ tone: "error", text: messageFor(e) });
    } finally {
      setBusy(false);
    }
  };

  const loading = sensitive.loading || consents.loading;
  // Opened to turn health facts on: the form starts with what is saved, because Save replaces the lists.
  // Set during render, once, when both loads are in (React's "adjust state on a prop change" pattern).
  if (!started && !loading && !sensitive.error && !consents.error) {
    setStarted(true);
    setEdit(current);
  }
  return (
    <Screen testID="settings-food-page" bottom={edit ? <Button full loading={busy} disabled={!agreed && !tick} onPress={() => void save()} testID="food-save">Save</Button> : undefined}>
      <PageHeader title="Allergies, diet and faith" />
      {loading ? <Loading /> : sensitive.error || consents.error ? <LoadError message={(sensitive.error ?? consents.error)!} onRetry={() => void Promise.all([sensitive.reload(), consents.reload()])} /> : edit ? (
        <View style={{ gap: space[4] }}>
          <Text variant="body" color="text-2">{sen.body}</Text>
          <Text variant="label">Diet and faith</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
            {DIETS.map((d) => <Chip key={d.key} selectedLook="soft" selected={edit.diet.includes(d.key)} onPress={() => setEdit({ ...edit, diet: toggle(edit.diet, d.key) })}>{d.label}</Chip>)}
          </View>
          <Text variant="label">Allergies</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
            {ALLERGENS.map((a) => <AllergenTile key={a.key} label={a.label} selected={edit.allergies.includes(a.key)} onPress={() => setEdit({ ...edit, allergies: toggle(edit.allergies, a.key) })} />)}
          </View>
          {!agreed ? <Checkbox checked={tick} onChange={setTick} label={sen.checkbox!} testID="food-consent" /> : null}
          {/* docs/legal/07 C-SEN: [Save] [Skip], and the "if no" line after a Skip. */}
          <Button variant="ghost" onPress={() => { setEdit(null); if (!agreed) setNote({ tone: "success", text: sen.ifNo }); }}>Skip</Button>
        </View>
      ) : (
        <View>
          <Section>
            <Row label="Diet and faith" detail={current.diet.length ? current.diet.map(label).join(", ") : "None saved"} />
            <Row label="Allergies" detail={current.allergies.length ? current.allergies.map(label).join(", ") : "None saved"} last />
          </Section>
          <View style={{ flexDirection: "row", gap: space[3], marginTop: space[4] }}>
            <Button variant="secondary" size="sm" icon="pencil-simple-line" onPress={() => setEdit(current)} testID="food-edit">Edit</Button>
            {s && (agreed || current.diet.length + current.allergies.length > 0) ? <Button variant="ghost" size="sm" onPress={() => setConfirm(true)} testID="food-delete">Delete all</Button> : null}
          </View>
          <Text variant="caption" color="muted" style={{ marginTop: space[3] }}>Never shown to friends or venues, and never used for ads. Always tell staff about allergies when you order.</Text>
        </View>
      )}
      {note ? <View style={{ marginTop: space[3] }}><Notice tone={note.tone}>{note.text}</Notice></View> : null}
      <Sheet open={confirm} title="Delete all food details?" onClose={() => setConfirm(false)}>
        <View style={{ gap: space[3] }}>
          <Text variant="body" color="text-2">Your allergies, diet and faith rules are deleted at once and we stop filtering places for them. Your spending limit and the areas you can't travel to are cleared too. You can add them again any time.</Text>
          <Button variant="danger" full loading={busy} onPress={() => void deleteAll()} testID="food-delete-confirm">Delete all</Button>
          <Button variant="ghost" full onPress={() => setConfirm(false)}>Keep them</Button>
        </View>
      </Sheet>
    </Screen>
  );
}

export function BlockedPage() {
  const b17 = useB17();
  const list = useLoad(() => b17.call("listBlocks"), "blocks");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const unblock = async (id: string) => {
    if (working) return;
    setWorking(id);
    setError(null);
    try {
      await b17.call("unblockUser", { params: { userId: id } });
      list.setData((d) => (d ? { blocked: d.blocked.filter((b) => b.id !== id) } : d));
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setWorking(null);
    }
  };
  const people = list.data?.blocked ?? [];
  return (
    <Screen testID="settings-blocked-page">
      <PageHeader title="Blocked people" />
      {list.loading ? <Loading /> : list.error || list.notServed ? <LoadError message={list.error ?? "We couldn't load this list."} onRetry={() => void list.reload()} /> :
        people.length === 0 ? <Text variant="body" color="text-2">You haven't blocked anyone.</Text> : (
          <Section footer="They are not told. When you unblock someone, nothing comes back by itself: follow or invite them again if you want to.">
            {people.map((p, i) => (
              <Row key={p.id} label={nameOf(p)} detail={`Blocked ${ago(p.blockedAt)}`} last={i === people.length - 1}
                right={<Button size="xs" variant="secondary" label={`Unblock ${nameOf(p)}`} disabled={working === p.id} onPress={() => void unblock(p.id)}>Unblock</Button>} />
            ))}
          </Section>
        )}
      {error ? <View style={{ marginTop: space[3] }}><Notice tone="error">{error}</Notice></View> : null}
    </Screen>
  );
}

const PLATFORM_NAME: Record<string, string> = { ios: "iPhone", android: "Android phone", web: "Web browser" };

export function SessionsPage() {
  const api = useApi();
  const router = useRouter();
  const { session } = useShell();
  const list = useLoad(() => api.call("listSessions"), "sessions");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  /** Ends every session, this phone's too (POST /auth/sign-out/everywhere), then clears this phone. */
  const everywhere = async () => {
    if (working) return;
    setWorking("all");
    setError(null);
    try {
      await api.call("signOutEverywhere");
      setSure(false);
      await session.signOut();
      router.replace("/tonight");
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setWorking(null);
    }
  };
  const out = useLeaving(everywhere);
  const end = async (id: string) => {
    if (working) return;
    setWorking(id);
    try {
      await api.call("endSession", { params: { sessionId: id } });
      list.setData((d) => (d ? { sessions: d.sessions.filter((s) => s.id !== id) } : d));
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setWorking(null);
    }
  };
  const sessions = list.data?.sessions ?? [];
  return (
    <Screen testID="settings-sessions-page">
      <PageHeader title="Signed-in phones" />
      {list.loading ? <Loading /> : list.error ? <LoadError message={list.error} onRetry={() => void list.reload()} /> : (
        <Section footer="Don't recognise one? Sign it out, then check your phone number is still yours.">
          {sessions.map((s, i) => (
            <Row key={s.id} label={`${PLATFORM_NAME[s.platform ?? ""] ?? "A device"}${s.current ? " (this one)" : ""}`}
              detail={`Signed in with ${s.method === "phone" ? "a phone code" : s.method === "google" ? "Google" : "Apple"} · used ${ago(s.lastUsedAt)}`}
              last={i === sessions.length - 1}
              right={s.current ? undefined : <Button size="xs" variant="secondary" label={`Sign out ${PLATFORM_NAME[s.platform ?? ""] ?? "this device"}`} disabled={working === s.id} onPress={() => void end(s.id)}>Sign out</Button>} />
          ))}
        </Section>
      )}
      <Button variant="danger" full onPress={() => setSure(true)} style={{ marginTop: space[4] }} testID="sign-out-everywhere">Sign out everywhere</Button>
      {error ? <View style={{ marginTop: space[3] }}><Notice tone="error">{error}</Notice></View> : null}
      <Sheet open={sure} title="Sign out everywhere?" onClose={() => setSure(false)}>
        <View style={{ gap: space[3] }}>
          <Text variant="body" color="text-2">Every phone and browser signed in to your account is signed out now, this one too. Sign in again with your number.</Text>
          {out.asking ? <CrewNotTold onStay={() => { out.stay(); setSure(false); }} onLeave={() => void out.leave()} busy={working === "all"} leaveLabel="Sign out everywhere anyway" /> : (
            <>
              <Button variant="danger" full loading={working === "all" || out.checking} onPress={() => void out.leave()} testID="sign-out-everywhere-confirm">Sign out everywhere</Button>
              <Button variant="ghost" full onPress={() => setSure(false)}>Cancel</Button>
            </>
          )}
        </View>
      </Sheet>
    </Screen>
  );
}
