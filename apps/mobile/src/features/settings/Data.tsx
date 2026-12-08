/**
 * Your data (docs/product/12 L3; docs/legal/01 section 8): download a copy, and delete your account.
 *
 * Download: one tap fetches B37's `GET /me/data-export` (a zip, at once) and hands it over: the share
 * sheet on a phone, the browser's download on the web (me/data/saveExport).
 * Delete: B37's `POST /me/account-deletion`. It signs you out on every phone at once and hides your
 * profile; after 7 days the account is deleted for good, well inside the 14 days the law allows
 * (reg. 12, Data Protection (General) Regulations 2021). Changing your mind inside the 7 days is by
 * email through the privacy notice for now (apps/api/src/modules/privacy/README.md). You choose whether
 * your Takes go too or stay public as "Former user" with no name or photo.
 */
import { Button, Notice, Sheet, space, Text, TextField, Toggle } from "../me/kit";
import { ApiCallError } from "@tonightly/contracts";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useApi, useSession, useShell } from "@/src/shell/Shell";
import { SettingsHome } from "./Home";
import { useB17 } from "../me/data/client";
import { useLoad } from "../me/data/load";
import { useOnce } from "../me/data/once";
import { saveExport } from "../me/data/saveExport";
import type { DeletionStatus } from "../me/data/types";
import { nav } from "../me/nav";
import { PageHeader } from "../me/ui";

/** "Mon 14 Dec" from "2026-12-14". */
export function dayLabel(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00+03:00`);
  return d.toLocaleDateString("en-KE", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Nairobi" });
}

/** The day to show after a deletion request: the server's `dueBy`, else the Nairobi day of `deleteAt`. */
export function closingDay(s: Pick<DeletionStatus, "dueBy" | "deleteAt">): string | null {
  if (s.dueBy && /^\d{4}-\d{2}-\d{2}$/.test(s.dueBy)) return s.dueBy;
  if (!s.deleteAt) return null;
  const t = new Date(s.deleteAt);
  if (Number.isNaN(t.getTime())) return null;
  return new Date(t.getTime() + 3 * 3600_000).toISOString().slice(0, 10);
}

/** Plain words for a failed download; the rate limit (3 an hour, 10 a day) says when to try again. */
export function exportError(e: unknown): string {
  if (e instanceof ApiCallError && e.code === "rate_limited") {
    const s = e.retryAfterSeconds;
    const when = !s ? "in a little while" : s < 90 ? `in ${s} seconds` : s < 5400 ? `in ${Math.ceil(s / 60)} minutes` : `in ${Math.ceil(s / 3600)} hours`;
    return `You've downloaded your data a few times already. Try again ${when}.`;
  }
  return messageFor(e);
}

export function DataPage() {
  const b17 = useB17();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const once = useOnce();

  const download = () => once(async () => {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const file = await b17.call("downloadMyData");
      const r = await saveExport(file);
      if (r === "shared") setSaved(file.fileName);
      else setError("This phone can't save the file. Ask us through the privacy notice and we'll send your data within 7 days.");
    } catch (e) {
      setError(exportError(e));
    } finally {
      setBusy(false);
    }
  });

  return (
    <Screen testID="settings-data-page">
      <PageHeader title="Download my data" />
      <Text variant="body" color="text-2">
        Get a copy of everything Plansy keeps about you: your profile, plans, votes, Takes, saves and consents. It comes at once, as one zip file you can save or send.
      </Text>
      <View style={{ marginTop: space[4], gap: space[3] }}>
        <Button full loading={busy} onPress={() => void download()} testID="export-download">{busy ? "Getting your data…" : "Download my data"}</Button>
        {saved ? <Notice tone="success" icon="check-circle">{`Your copy is ready: ${saved}. Keep it somewhere safe; it holds your personal data.`}</Notice> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
      </View>
    </Screen>
  );
}

export function DeletePage() {
  const router = useRouter();
  const b17 = useB17();
  const api = useApi();
  const { session } = useShell();
  const signedIn = useSession().status === "signedIn";
  const [keepTakes, setKeepTakes] = useState(false);
  // Takes kept as "Former user" are shown to everyone (B08 treats a missing owner as public), so a
  // person who kept their Takes to friends or to themselves is told plainly what "keep" would mean.
  const profile = useLoad(() => api.call("getMyProfile"), "my-profile");
  // Until the setting is known (still loading, or it failed), give the plain warning, never the mild one.
  const audience = profile.data?.privacy.takes ?? null;
  const [word, setWord] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ day: string | null; keepTakes: boolean } | null>(null);
  const once = useOnce();

  const remove = () => once(async () => {
    if (word.trim().toUpperCase() !== "DELETE") return;
    setBusy(true);
    setError(null);
    try {
      const r = await b17.call("requestAccountDeletion", { body: { confirm: "DELETE", keepTakes } });
      setConfirm(false);
      setDone({ day: closingDay(r), keepTakes: r.keepTakes });
      // The API has already ended every other session and treats this one as signed out, so its
      // sign-out call may answer 401: the phone is cleared all the same (keychain and saved answers).
      await session.signOut().catch(() => undefined);
    } catch (e) {
      setConfirm(false);
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  });

  if (!done && !signedIn) return <SettingsHome />;
  if (done) {
    return (
      <Screen testID="account-deleted">
        <View style={{ marginTop: space[16], gap: space[3] }}>
          <Text variant="title-1" heading>Your account is closing.</Text>
          <Text variant="body" color="text-2" testID="deleted-when">{`You're signed out on every phone and your profile is hidden. Everything is deleted ${done.day ? `by ${dayLabel(done.day)}` : "within 14 days"}${done.keepTakes ? ", except your Takes, which stay public as “Former user” with no name or photo" : ""}.`}</Text>
          <Text variant="body" color="text-2">Changed your mind? Email us through the privacy notice within 7 days and we'll keep your account.</Text>
          <Text variant="body" color="text-2">We keep only what the law needs: booking and payment records, proof of your consents, and reports of abuse.</Text>
          <Button full onPress={() => router.replace("/tonight")} style={{ marginTop: space[3] }} testID="deleted-ok">OK</Button>
        </View>
      </Screen>
    );
  }

  return (
    <Screen testID="settings-delete-page">
      <PageHeader title="Delete my account" />
      <View style={{ gap: space[4] }}>
        <Text variant="body" color="text-2">
          You're signed out on every phone at once and your profile is hidden. After 7 days we delete your account, profile, plans you organised (members are told), saves, private answers and contact matches. To change your mind in those 7 days, email us through the privacy notice.
        </Text>
        <Notice tone="plain" icon="info">Want a copy first? Download your data before you delete.</Notice>
        <Button variant="ghost" size="sm" onPress={() => router.push(nav.settings("data") as never)} style={{ alignSelf: "flex-start" }}>Download my data</Button>
        {audience === "everyone" ? (
          <Toggle checked={keepTakes} onChange={setKeepTakes} label="Keep my Takes public" description={"They stay as “Former user”, with no name or photo. Off: they are deleted too."} />
        ) : (
          <Toggle checked={keepTakes} onChange={setKeepTakes} label="Make my Takes public as “Former user”"
            description={`${audience === "friends" ? "Your Takes are now for friends only. " : audience === "only_me" ? "Your Takes are now only for you. " : ""}Kept as “Former user”, everyone could read them, with no name or photo. Off: they are deleted too.`} />
        )}
        <Button variant="danger" full onPress={() => { setWord(""); setConfirm(true); }} testID="delete-start">Delete my account</Button>
        {error ? <Notice tone="error">{error}</Notice> : null}
      </View>
      <Sheet open={confirm} title="Are you sure?" onClose={() => { setConfirm(false); setWord(""); }}>
        <View style={{ gap: space[3] }}>
          <Text variant="body" color="text-2">This can't be undone. Type DELETE to confirm.</Text>
          <TextField label="Type DELETE" value={word} onChangeText={setWord} autoCapitalize="characters" autoCorrect={false} testID="delete-word" />
          <Button variant="danger" full loading={busy} disabled={word.trim().toUpperCase() !== "DELETE"} onPress={() => void remove()} testID="delete-confirm">Delete my account</Button>
          <Button variant="ghost" full onPress={() => { setConfirm(false); setWord(""); }}>Keep my account</Button>
        </View>
      </Sheet>
    </Screen>
  );
}
