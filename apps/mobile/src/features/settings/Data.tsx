/**
 * Your data (docs/product/12 L3; docs/legal/01 section 8): download a copy, and delete your account.
 * Deleting signs you out at once and hides your profile; everything goes within 14 days
 * (reg. 12, Data Protection (General) Regulations 2021). You choose whether your Takes go too or
 * stay public as "Former user" with no name or photo.
 */
import { Button, Notice, Sheet, space, Text, TextField, Toggle } from "../me/kit";
import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useApi, useSession, useShell } from "@/src/shell/Shell";
import { SettingsHome } from "./Home";
import { isNotServed, useB17 } from "../me/data/client";
import { useLoad } from "../me/data/load";
import { useOnce } from "../me/data/once";
import type { DataRequest } from "../me/data/types";
import { nav } from "../me/nav";
import { ago, LoadError, Loading, OpensSoon, PageHeader, Row, Section } from "../me/ui";

const STATUS: Record<DataRequest["status"], string> = { received: "Received", in_progress: "Being prepared", done: "Ready", rejected: "Couldn't be done" };

/** "Mon 14 Dec" from "2026-12-14". */
export function dayLabel(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00+03:00`);
  return d.toLocaleDateString("en-KE", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Nairobi" });
}

export function DataPage() {
  const b17 = useB17();
  const list = useLoad(() => b17.call("listDataRequests"), "data-requests");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const once = useOnce();
  const exports = (list.data?.requests ?? []).filter((r) => r.type === "export");
  const pending = exports.some((r) => r.status === "received" || r.status === "in_progress");

  const ask = () => once(async () => {
    setBusy(true);
    setError(null);
    try {
      const { request } = await b17.call("requestDataExport");
      list.setData((d) => ({ requests: [request, ...(d?.requests ?? []).filter((r) => r.id !== request.id)] }));
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  });

  return (
    <Screen testID="settings-data-page">
      <PageHeader title="Download my data" />
      <Text variant="body" color="text-2">
        Get a copy of everything Plansy keeps about you: your profile, plans, votes, Takes, saves and consents. We prepare it within 7 days and tell you in Activity when it's ready.
      </Text>
      <View style={{ marginTop: space[4] }}>
        {list.loading ? <Loading /> : list.notServed ? <OpensSoon what="Downloading your data" still="Until then, ask us through the privacy notice and we'll send it within 7 days." /> : list.error ? <LoadError message={list.error} onRetry={() => void list.reload()} /> : (
          <View style={{ gap: space[3] }}>
            <Button full loading={busy} disabled={pending} onPress={() => void ask()} testID="export-ask">{pending ? "Your copy is being prepared" : "Ask for a copy"}</Button>
            {exports.length ? (
              <Section title="Your requests">
                {exports.map((r, i) => (
                  <Row key={r.id} label={`${STATUS[r.status]} · asked ${ago(r.createdAt)}`} detail={r.status === "done" ? (r.downloadExpiresAt ? `Link works until ${new Date(r.downloadExpiresAt).toLocaleString("en-KE", { timeZone: "Africa/Nairobi", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : null) : `Ready by ${dayLabel(r.dueDate)}`}
                    last={i === exports.length - 1} testID={`export-${r.id}`}
                    right={r.status === "done" && r.downloadUrl ? <Button size="xs" variant="secondary" onPress={() => void Linking.openURL(r.downloadUrl!)}>Download</Button> : undefined} />
                ))}
              </Section>
            ) : null}
          </View>
        )}
        {error ? <View style={{ marginTop: space[3] }}><Notice tone="error">{error}</Notice></View> : null}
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
  const [done, setDone] = useState<string | null>(null);
  const once = useOnce();

  const remove = () => once(async () => {
    if (word.trim().toUpperCase() !== "DELETE") return;
    setBusy(true);
    setError(null);
    try {
      const r = await b17.call("deleteAccount", { body: { confirm: "DELETE", keepTakes } });
      setConfirm(false);
      setDone(r.deletesBy);
      // The API has already ended every session; this clears the phone (keychain and saved answers).
      await session.signOut();
    } catch (e) {
      setConfirm(false);
      setError(isNotServed(e) ? "Deleting from the app opens soon. Until then, ask us through the privacy notice and we'll do it within 14 days." : messageFor(e));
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
          <Text variant="body" color="text-2">{`You're signed out and your profile is hidden. Everything is deleted by ${dayLabel(done)}${keepTakes ? ", except your Takes, which stay public as “Former user” with no name or photo" : ""}.`}</Text>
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
          You're signed out at once and your profile is hidden. Within 14 days we delete your account, profile, plans you organised (members are told), saves, private answers and contact matches.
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
