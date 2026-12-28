/**
 * Name and profile (also "Correct my details", the Act's right to correction), Interests
 * (persona, taste picks, start areas and budget from onboarding) and Language.
 */
import { ApiCallError, type Me } from "@tonightly/contracts";
import { Button, Chip, Notice, space, Text, TextField, Toggle } from "../me/kit";
import { useState } from "react";
import { View } from "react-native";
import { choose, SAVING, useWanted } from "@/src/features/me/data/choices";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { accountClient } from "@/src/shell/api";
import { accountKeys } from "@/src/shell/prefs";
import { Screen } from "@/src/shell/Screen";
import { useApi, useSession, useShell } from "@/src/shell/Shell";
import { AREAS, BUDGET_BANDS, MAX_AREAS, PERSONAS, sameKeys, TASTES, toggle, type BudgetKey } from "../onboarding/model";
import { readLocalAnswers, type LocalAnswers } from "../onboarding/save";
import { useLoad } from "../me/data/load";
import { LoadError, Loading, PageHeader, Row, Section } from "../me/ui";
import { useConsents } from "./choices";
import { latestConsents } from "./consents";
import { useUnsaved } from "./unsaved";

const HANDLE = /^[a-z0-9_.]{3,30}$/;

export function AccountPage() {
  const api = useApi();
  const { session: store } = useShell();
  const session = useSession();
  const me = session.status === "signedIn" ? session.user : null;
  const profile = useLoad(() => api.call("getMyProfile"), "my-profile");
  const [form, setForm] = useState<{ firstName: string; handle: string; bio: string; food: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const wanted = useWanted("account");

  if (!form && me && profile.data) {
    setForm({ firstName: me.firstName ?? "", handle: me.handle ?? "", bio: profile.data.bio ?? "", food: profile.data.favouriteCuisine ?? "" });
  }
  const dirty = !!me && !!form && !!profile.data && (
    form.firstName.trim() !== (me.firstName ?? "") || form.handle !== (me.handle ?? "")
    || (form.bio.trim() || null) !== (profile.data.bio ?? null) || (form.food.trim() || null) !== (profile.data.favouriteCuisine ?? null));
  const { onBack, guard } = useUnsaved(dirty);
  if (!me) return null;
  // Once the form is up it stays up: the profile loads again after a save and when the switch below changes.
  if (!form) return <Screen><PageHeader title="Name and profile" />{profile.error ? <LoadError message={profile.error} onRetry={() => void profile.reload()} /> : <Loading shape="form" rows={4} />}</Screen>;

  // A username can be changed but not removed (the API has no "none"); none yet is fine.
  const handleOk = form.handle ? HANDLE.test(form.handle) : !me.handle;
  // A name, once given, can be changed but not emptied (the API needs one); without one, the rest still saves.
  const nameOk = !!form.firstName.trim() || !me.firstName;
  /** This answer may have set out before the switch below was saved: what the phone last heard about that stays. */
  const keepUser = async (next: Me) => {
    const now = store.getState();
    await store.setUser(now.status === "signedIn" ? { ...next, saidUnder18: now.user.saidUnder18 } : next);
  };
  const save = async () => {
    if (!nameOk || !handleOk) return;
    // Both parts of the save belong to the account that tapped it.
    const mine = accountClient(store, api, me.id);
    setBusy(true);
    setNote(null);
    try {
      const meBody: { firstName?: string; handle?: string } = {};
      if (form.firstName.trim() && form.firstName.trim() !== (me.firstName ?? "")) meBody.firstName = form.firstName.trim();
      if (form.handle && form.handle !== (me.handle ?? "")) meBody.handle = form.handle;
      // The session keeps the name the app shows: give it the updated account.
      if (Object.keys(meBody).length) await keepUser(await mine.call("updateMe", { body: meBody }));
      const bio = form.bio.trim() || null;
      const food = form.food.trim() || null;
      if (bio !== profile.data?.bio || food !== profile.data?.favouriteCuisine) {
        await mine.call("updateMyProfile", { body: { bio, favouriteCuisine: food } });
        await profile.reload();
      }
      setNote({ tone: "success", text: "Saved." });
    } catch (e) {
      setNote({ tone: "error", text: e instanceof ApiCallError && e.code === "conflict" ? "That username is taken. Try another." : messageFor(e) });
    } finally {
      setBusy(false);
    }
  };

  // Sent at once, like the same switch on the web: it should not wait for the Save button.
  const setUnder18 = (v: boolean) => {
    setNote(null);
    void choose({
      about: "account", field: "under18", value: v, what: "\"I'm under 18\"",
      run: () => api.call("updateMe", { body: { saidUnder18: v } }),
      ok: (user) => store.setUser(user),
      read: async () => {
        const was = store.getState();
        const now = await api.call("getMe");
        // Something newer was saved while this was on its way: it may be from before that.
        if (store.getState() === was) await store.setUser(now);
      },
    });
  };
  const going = wanted("under18");

  return (
    <Screen testID="settings-account-page" bottom={<Button full loading={busy} disabled={!nameOk || !handleOk} onPress={() => void save()} testID="account-save">Save</Button>}>
      <PageHeader title="Name and profile" onBack={onBack} />
      {guard}
      <View style={{ gap: space[4] }}>
        <TextField label="First name" value={form.firstName} onChangeText={(v) => setForm({ ...form, firstName: v })} maxLength={40} autoComplete="given-name" testID="first-name" />
        <TextField label="Username" value={form.handle} onChangeText={(v) => setForm({ ...form, handle: v.toLowerCase() })} maxLength={30} autoCapitalize="none"
          hint={me.handle ? "You can change your username, not remove it." : "Letters, numbers, dots and underscores."}
          error={handleOk ? undefined : form.handle ? "3 to 30 letters, numbers, dots or underscores." : "You can change your username, not remove it."} testID="handle" />
        <TextField label="About me" value={form.bio} onChangeText={(v) => setForm({ ...form, bio: v })} maxLength={300} multiline placeholder="Weekend brunch hunter, Westlands" testID="bio" />
        <TextField label="Favourite food" value={form.food} onChangeText={(v) => setForm({ ...form, food: v })} maxLength={60} placeholder="Nyama choma" />
        <Text variant="caption" color="muted">Your name, username, about and favourite food are on your profile. Your phone number never is.</Text>
        <Toggle checked={going ?? me.saidUnder18 ?? false} onChange={setUnder18} label="I'm under 18" description={going !== undefined ? SAVING : "Turn this on and we leave out 18+ and 21+ places for you."} />
        {!nameOk ? <Notice tone="warning">Your first name can be changed, not removed: friends see it in plans.</Notice> : null}
        {note ? <Notice tone={note.tone}>{note.text}</Notice> : null}
      </View>
    </Screen>
  );
}

/**
 * Persona and taste picks are on the account (API); start areas and budget stay on this phone under your
 * account until the API has a place for them (B12's LocalAnswers, same storage). A save of the picks replaces all of
 * them, so they are read from the account first and sent only when they differ from what it holds.
 */
export function InterestsPage() {
  const api = useApi();
  const { kv, session: store } = useShell();
  const session = useSession();
  const userId = session.status === "signedIn" ? session.user.id : "";
  const profile = useLoad(() => api.call("getMyProfile"), "my-profile");
  const local = useLoad(async () => (await readLocalAnswers(kv, userId)) ?? { areas: [], tastes: [], budget: null }, `local:${userId}`, !!userId);
  const taste = useLoad(() => api.call("getMyTaste"), "my-taste");
  // With popular picks on (a no to personalisation) the account keeps no taste picks.
  const { latest } = useConsents();
  const [persona, setPersona] = useState<string | null | undefined>(undefined);
  const [answers, setAnswers] = useState<LocalAnswers | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "error" | "success" | "warning"; text: string } | null>(null);
  /** What the page held when it was last read or saved, to tell whether leaving would lose something. */
  const [kept, setKept] = useState<{ persona: string | null; answers: LocalAnswers } | null>(null);
  const [areaFull, setAreaFull] = useState(false);
  if (persona === undefined && profile.data) setPersona(profile.data.persona);
  // The account's picks. When it holds none (cleared by a no), the ones kept on this phone, for the person to save again.
  if (!answers && local.data && taste.data) setAnswers({ ...local.data, tastes: taste.data.tiles ?? local.data.tastes });
  if (!kept && answers && persona !== undefined) setKept({ persona, answers });
  const dirty = !!kept && !!answers && ((persona ?? null) !== kept.persona || answers.budget !== kept.answers.budget
    || !sameKeys(answers.tastes, kept.answers.tastes) || !sameKeys(answers.areas, kept.answers.areas));
  const { onBack, guard } = useUnsaved(dirty);
  const popularOnly = latest.get("personalisation")?.granted === false;

  if (profile.loading || local.loading || taste.loading || !answers) {
    const failed = profile.error ?? taste.error ?? (taste.notServed ? "We can't show your interests right now. Try again in a while." : null);
    const again = () => {
      if (!profile.data) void profile.reload();
      if (!taste.data) void taste.reload();
    };
    return <Screen><PageHeader title="Interests" />{failed ? <LoadError message={failed} onRetry={again} /> : <Loading shape="form" />}</Screen>;
  }

  const save = async () => {
    // Each part of the save belongs to the account that tapped it.
    const mine = accountClient(store, api, userId);
    setBusy(true);
    setNote(null);
    try {
      if (persona !== profile.data?.persona) await mine.call("updateMyProfile", { body: { persona: (persona ?? null) as never } });
      await kv.set(accountKeys.localAnswers(userId), JSON.stringify(answers));
      // The picks are also the starting taste the suggestion engine reads (pb2: PUT /me/taste).
      // Picks this page does not offer go along unchanged.
      const held = taste.data?.tiles ?? [];
      const tiles = answers.tastes.filter((t) => TASTES.some((x) => x.key === t) || held.includes(t));
      let notKept: string | null = null;
      if (!sameKeys(tiles, held)) {
        const r = await mine.call("putMyTaste", { body: { tiles } });
        if (r.saved) taste.setData(() => ({ tiles }));
        else {
          // Asked again here: the choice may have changed since the page opened.
          const now = latestConsents((await mine.call("listConsents")).consents).get("personalisation");
          notKept = now?.granted === false
            ? "Saved, but your taste picks weren't, because popular picks is on. To change that, turn on Personalised picks in Settings, Privacy and consents, More permissions."
            : "Saved, but your taste picks weren't changed on your account.";
        }
      }
      setKept({ persona: persona ?? null, answers });
      setNote(notKept ? { tone: "warning", text: notKept } : { tone: "success", text: "Saved." });
    } catch (e) {
      setNote({ tone: "error", text: messageFor(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen testID="settings-interests-page" bottom={<Button full loading={busy} onPress={() => void save()} testID="interests-save">Save</Button>}>
      <PageHeader title="Interests" onBack={onBack} />
      {guard}
      <Text variant="label" style={{ marginBottom: space[2] }}>I'm mostly</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }} role="radiogroup" aria-label="I'm mostly">
        {PERSONAS.map((p) => <Chip key={p.key} icon={p.icon} selected={persona === p.key} onPress={() => setPersona(persona === p.key ? null : p.key)}>{p.title}</Chip>)}
      </View>
      <Text variant="label" style={{ marginTop: space[5], marginBottom: space[2] }}>What you love</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        {TASTES.map((t) => <Chip key={t.key} selectedLook="soft" selected={answers.tastes.includes(t.key)} onPress={() => setAnswers({ ...answers, tastes: toggle(answers.tastes, t.key) })}>{t.label}</Chip>)}
      </View>
      <Text variant="label" style={{ marginTop: space[5], marginBottom: space[2] }}>{`Where you usually start (up to ${MAX_AREAS})`}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        {AREAS.map((a) => <Chip key={a.slug} selectedLook="soft" selected={answers.areas.includes(a.slug)} onPress={() => {
          setAreaFull(!answers.areas.includes(a.slug) && answers.areas.length >= MAX_AREAS);
          setAnswers({ ...answers, areas: toggle(answers.areas, a.slug, MAX_AREAS) });
        }}>{a.name}</Chip>)}
      </View>
      {areaFull ? <View style={{ marginTop: space[2] }}><Notice tone="warning">{`You can pick up to ${MAX_AREAS}. Take one off first.`}</Notice></View> : null}
      <Text variant="label" style={{ marginTop: space[5], marginBottom: space[2] }}>Usual spend a head</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }} role="radiogroup" aria-label="Usual spend a head">
        {BUDGET_BANDS.map((b) => <Chip key={b.key} selected={answers.budget === b.key} onPress={() => setAnswers({ ...answers, budget: answers.budget === b.key ? null : (b.key as BudgetKey) })}>{b.label}</Chip>)}
      </View>
      <Text variant="caption" color="muted" style={{ marginTop: space[3] }}>{`${popularOnly ? "Popular picks is on, so taste picks aren't used." : "Your picks shape your suggestions."} Areas and budget stay on this phone for now and are wiped when you sign out.`}</Text>
      {note ? <View style={{ marginTop: space[3] }}><Notice tone={note.tone}>{note.text}</Notice></View> : null}
    </Screen>
  );
}

/**
 * English only. Swahili comes in V1 (docs/legal/07 rule 5: each Swahili text gets its own version); it is
 * not listed until then, because the stores refuse "coming soon" items in a build under review.
 */
export function LanguagePage() {
  return (
    <Screen testID="settings-language-page">
      <PageHeader title="Language" />
      <Section>
        <Row label="English" right={<Text variant="footnote" color="muted">Selected</Text>} last />
      </Section>
    </Screen>
  );
}
