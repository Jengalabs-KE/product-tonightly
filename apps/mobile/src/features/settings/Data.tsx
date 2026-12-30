/**
 * Your data (docs/product/12 L3; docs/legal/01 section 8): download a copy, and delete your account,
 * on the API's privacy routes (B37r). Deleting signs you out on your other phones at once and deletes
 * everything after 7 days; until then you can sign in again and keep the account (reg. 12, Data
 * Protection (General) Regulations 2021: within 14 days). You choose whether your Takes go too or
 * stay public as "Former user" with no name or profile photo (their own photos stay: private.delete_account).
 */
import { Button, Notice, Sheet, space, Text, TextField, Toggle } from "../me/kit";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useSession, useShell } from "@/src/shell/Shell";
import { SettingsHome } from "./Home";
import { API_URL } from "@/src/shell/config";
import { useB17 } from "../me/data/client";
import { useLoad } from "../me/data/load";
import { useMyProfile } from "./choices";
import { useOnce } from "../me/data/once";
import type { DeletionStatus } from "../me/data/types";
import { nav } from "../me/nav";
import { LoadError, PageHeader } from "../me/ui";
import { downloadMyData, type RightsDevice } from "./rights";
import { partiesInApp } from "../party/on";
import { CrewNotTold, useLeaving } from "./leaving";

/** What stays after deletion, in the web's words (app/(consumer)/me/privacy/_parts/DataRights.tsx). */
const STAYS = "Your part of a shared bill stays for the others, without your name. Things you typed for others, such as a note on a suggestion or a friend's name, can stay in their plans. We also keep some records, such as booking and payment records, proof of your consents, and reports of abuse.";
/** A plan nobody else may run (plans/organiser-gone.ts), and a host's party (private.party_host_gone). */
const CALLED_OFF = "If none of the others can take it over, it is called off when your account is deleted.";
const PARTY = "A party you host that others have joined or answered stays for them. If it is still to come, it is called off when your account is deleted. Guests with the app get a notice, unless they turned notices off. It can come later or show only in Activity. Tell the others yourself before then. Your answer to a party, with your first name, stays on its guest list until your account is deleted.";

/** "Mon 14 Dec" from "2026-12-14". */
export function dayLabel(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00+03:00`);
  return d.toLocaleDateString("en-KE", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Nairobi" });
}

export function DataPage({ device }: { device?: RightsDevice } = {}) {
  const { session, deviceId } = useShell();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const once = useOnce();

  const download = () => once(async () => {
    setBusy(true);
    setNote(null);
    try {
      const r = await downloadMyData({ session, deviceId, baseUrl: API_URL, device });
      setNote(r.kind === "error"
        ? { tone: "error", text: r.message }
        : { tone: "success", text: `Your file is ready: ${r.fileName}. It holds only your own data.` });
    } finally {
      setBusy(false);
    }
  });

  return (
    <Screen testID="settings-data-page">
      <PageHeader title="Download my data" />
      <Text variant="body" color="text-2">
        Get a copy of everything Plansy keeps about you: your account, profile, plans, votes, messages, Takes, saves and consents. Never anyone else's. It comes as one zip file.
      </Text>
      {/* The API's limit (apps/api privacy binder, data_export). */}
      <Text variant="footnote" color="muted" style={{ marginTop: space[2] }}>Up to 3 times an hour and 10 a day. It can take a moment.</Text>
      <View style={{ marginTop: space[4], gap: space[3] }}>
        <Button full loading={busy} onPress={() => void download()} testID="export-download">{busy ? "Preparing your file…" : "Download my data"}</Button>
        {note ? <Notice tone={note.tone}>{note.text}</Notice> : null}
      </View>
    </Screen>
  );
}

/**
 * The page stays when the session ends on it, to say that the account is still set to be deleted. Everything chosen on
 * it belongs to one person and goes with them.
 */
export function DeletePage() {
  const session = useSession();
  const [last, setLast] = useState<{ id: string; deleteAt: string | null } | null>(null);
  const [chose, setChose] = useState(false);
  const [openedAt] = useState(() => Date.now());
  if (session.status === "signedIn") {
    const { id, deleteAt = null } = session.user;
    if (last?.id !== id || last.deleteAt !== deleteAt) {
      setLast({ id, deleteAt });
      if (last?.id !== id) setChose(false);
    }
    return <DeleteAccount key={id} userId={id} onLeaving={() => setChose(true)} />;
  }
  const still = !chose && last?.deleteAt && Date.parse(last.deleteAt) > openedAt ? dayLabel(last.deleteAt) : undefined;
  return <SettingsHome stillDeleting={still} />;
}

function DeleteAccount({ userId, onLeaving }: { userId: string; onLeaving: () => void }) {
  const router = useRouter();
  const b17 = useB17();
  const { session } = useShell();
  const status = useLoad<DeletionStatus>(() => b17.call("getAccountDeletion"), "account-deletion");
  const [keepTakes, setKeepTakes] = useState(false);
  // Takes kept as "Former user" are shown to everyone (B08 treats a missing owner as public), so a
  // person who kept their Takes to friends or to themselves is told plainly what "keep" would mean.
  const profile = useMyProfile();
  // Until the setting is known (still loading, or it failed), give the plain warning, never the mild one.
  const audience = profile.data?.privacy.takes ?? null;
  const [word, setWord] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Just kept: the form comes back, and this says why nothing more will happen. */
  const [kept, setKept] = useState(false);
  const once = useOnce();

  /** The account on the phone says when it will be deleted. Only this person's: an answer may come after they left. */
  const setDeleteAt = async (deleteAt: string | null) => {
    const state = session.getState();
    if (state.status === "signedIn" && state.user.id === userId && (state.user.deleteAt ?? null) !== deleteAt) await session.setUser({ ...state.user, deleteAt });
  };

  const remove = () => once(async () => {
    if (word.trim().toUpperCase() !== "DELETE") return;
    setBusy(true);
    setError(null);
    setKept(false);
    try {
      const r = await b17.call("requestAccountDeletion", { body: { confirm: "DELETE", keepTakes } });
      setConfirm(false);
      // Saved on the phone too: the next start reads it to open on "Keep my account", not Today.
      await setDeleteAt(r.deleteAt);
      status.setData(() => r);
    } catch (e) {
      setConfirm(false);
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  });

  const keep = () => once(async () => {
    setBusy(true);
    setError(null);
    try {
      // Known before the try: a refusal ends the session, and the page then says the account is still to be deleted.
      if (status.data?.deleteAt) await setDeleteAt(status.data.deleteAt);
      const r = await b17.call("cancelAccountDeletion");
      // The saved account still says "waiting to be deleted": the next start would come back here.
      await setDeleteAt(null);
      setKeepTakes(false); // asked again another day, the choice is made again
      status.setData(() => r);
      setKept(true);
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  });

  const leave = async () => {
    onLeaving();
    // The API has already ended every other session; this clears the phone (keychain and saved answers).
    await session.signOut();
    router.replace("/tonight");
  };
  const out = useLeaving(leave);

  const st = status.data;
  if (st?.scheduled && st.deleteAt) {
    return (
      <Screen testID="account-deletion-pending">
        <View style={{ marginTop: space[16], gap: space[3] }}>
          <Text variant="title-1" heading>{`Your account will be deleted on ${dayLabel(st.deleteAt)}.`}</Text>
          <Text variant="body" color="text-2">{`You're signed out on your other phones. Changed your mind? Tap Keep my account. Until ${dayLabel(st.deleteAt)} you can also sign in again with your number and keep it.${st.keepTakes ? " Your Takes stay public as “Former user”, with no name or profile photo. Photos you put in them stay too." : " Your Takes will be deleted too."}`}</Text>
          <Text variant="body" color="text-2">{STAYS}</Text>
          <Button full loading={busy} onPress={() => void keep()} style={{ marginTop: space[3] }} testID="deletion-keep">Keep my account</Button>
          {out.asking ? <CrewNotTold onStay={out.stay} onLeave={() => void out.leave()} busy={busy} /> : (
            <Button variant="ghost" full disabled={busy || out.checking} onPress={() => void out.leave()} testID="deletion-leave">Sign me out</Button>
          )}
          {error ? <Notice tone="error">{error}</Notice> : null}
        </View>
      </Screen>
    );
  }

  return (
    <Screen testID="settings-delete-page">
      <PageHeader title="Delete my account" />
      {kept ? <View style={{ marginBottom: space[4] }}><Notice tone="success">Your account is kept. Nothing will be deleted.</Notice></View> : null}
      {/* The form shows at once; a pending deletion, once known, takes over the screen. */}
      {/* Nothing is called safe here: votes and plans go with the account. */}
      {status.error ? <LoadError safe={false} message={status.error} onRetry={() => void status.reload()} /> : (
        <View style={{ gap: space[4] }}>
          <Text variant="body" color="text-2">
            {`We sign you out on your other phones now. After 7 days we delete your account, profile, plans you alone are in, votes, messages, saves, private answers and contact matches. Plans with other members stay for them. If you organise one, someone else in it takes over now and everyone in it is told; you don't get it back if you keep your account. ${CALLED_OFF} Plans where everyone else only used the link are deleted.${partiesInApp() ? ` ${PARTY}` : ""} ${STAYS} Until then you can sign in again and keep your account.`}
          </Text>
          <Notice tone="plain" icon="info">Want a copy first? Download your data before you delete.</Notice>
          <Button variant="ghost" size="sm" onPress={() => router.push(nav.settings("data") as never)} style={{ alignSelf: "flex-start" }}>Download my data</Button>
          {audience === "everyone" ? (
            <Toggle checked={keepTakes} onChange={setKeepTakes} label="Keep my Takes public" description={"They stay as “Former user”, with no name or profile photo. Photos you put in them stay too. Off: they are deleted too."} />
          ) : (
            <Toggle checked={keepTakes} onChange={setKeepTakes} label="Make my Takes public as “Former user”"
              description={`${audience === "friends" ? "Your Takes are now for friends only. " : audience === "only_me" ? "Your Takes are now only for you. " : ""}Kept as “Former user”, everyone could read them, with no name or profile photo. Photos you put in them stay too. Off: they are deleted too.`} />
          )}
          <Button variant="danger" full onPress={() => { setWord(""); setConfirm(true); }} testID="delete-start">Delete my account</Button>
          {error ? <Notice tone="error">{error}</Notice> : null}
        </View>
      )}
      <Sheet open={confirm} title="Are you sure?" onClose={() => { setConfirm(false); setWord(""); }}>
        <View style={{ gap: space[3] }}>
          <Text variant="body" color="text-2">Your account is deleted after 7 days. Type DELETE to confirm.</Text>
          <TextField label="Type DELETE" value={word} onChangeText={setWord} autoCapitalize="characters" autoCorrect={false} testID="delete-word" />
          <Button variant="danger" full loading={busy} disabled={word.trim().toUpperCase() !== "DELETE"} onPress={() => void remove()} testID="delete-confirm">Delete my account</Button>
          <Button variant="ghost" full onPress={() => { setConfirm(false); setWord(""); }}>Keep my account</Button>
        </View>
      </Sheet>
    </Screen>
  );
}
