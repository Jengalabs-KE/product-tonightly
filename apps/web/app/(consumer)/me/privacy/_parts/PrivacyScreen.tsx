"use client";
// Privacy (screen 45): who sees what, each consent with its own switch, and your rights under the
// Kenya Data Protection Act 2019, with download and delete on the API's privacy routes (B37r).
// pb6: contacts, location and health facts moved to PrivacyConsents (v3, asks before off, words before on).
// Copied from src/consumer/me/Privacy.tsx (B18), which this part may not edit; that file is now
// unused and can be deleted by its owner.
import { useCallback, useEffect, useState } from "react";
import type { ResponseOf } from "@tonightly/contracts";
import { useRouter } from "next/navigation";
import { Button, Notice, SegmentedControl, Text } from "@tonightly/ui-web";
import { ListGroup, ListRow, Text as Text3 } from "@tonightly/ui-web/v2";
import { GroupHead, Panel, stateWords } from "@/src/consumer/me/parts";
import { errorText, useSession } from "@/src/consumer/session/SessionProvider";
import { latestConsents, onAgainNote } from "@/src/consumer/me/consentFlow";
import { DataRights } from "./DataRights";
import { PrivacyConsents } from "./PrivacyConsents";
import { useAnswers } from "./useAnswers";

type Profile = ResponseOf<"getMyProfile">;
type ConsentType = ResponseOf<"listConsents">["consents"][number]["type"];
type Audience = "everyone" | "friends" | "only_me";

const WORDING = "web-2026-11-30";
const CONSENTS: Array<{ type: ConsentType; label: string; description: string }> = [
  { type: "notifications", label: "Notifications", description: "Votes closing, “It's on”, reminders on the day." },
  { type: "whatsapp_reminders", label: "WhatsApp reminders", description: "Plan reminders on WhatsApp on the day of a plan." },
  { type: "personalisation", label: "Suggestions for you", description: "Use your saves and plans to pick what to show first." },
  { type: "marketing", label: "News from Plansy", description: "Now and then: new features and city guides." },
];

/** Signs every device out, this browser too (POST /auth/sign-out/everywhere). */
export function SignOutEverywhere() {
  const { api, signOut } = useSession();
  const router = useRouter();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.call("signOutEverywhere");
      await signOut();
      router.push("/");
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <div className="c-stack" style={{ gap: "0.625rem", alignItems: "flex-start" }}>
      <Text variant="caption" color="muted" as="p">Lost a phone, or signed in somewhere you shouldn't stay? This signs out every phone and browser on your account, this one too.</Text>
      {sure ? (
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <Button variant="danger" size="sm" loading={busy} onClick={() => void go()}>Yes, sign out everywhere</Button>
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => setSure(false)}>Cancel</Button>
        </div>
      ) : (
        <Button variant="secondary" size="sm" onClick={() => setSure(true)}>Sign out everywhere…</Button>
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}

export function PrivacyScreen({ parties = false }: { parties?: boolean }) {
  const { state, api } = useSession();
  const member = state.status === "signed-in" && state.me.kind === "member";
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileFailed, setProfileFailed] = useState(false);
  const answers = useAnswers();
  const latest = latestConsents(answers.rows);
  // A switch moves at the tap, and goes back when the answer is refused. Its words say only what is on record.
  const [tapped, setTapped] = useState<Partial<Record<ConsentType, boolean>>>({});
  // What happened to the last tap, said in the card that was used (the top of the page is off screen).
  const [note, setNote] = useState<{ card: "who" | "allow"; tone: "success" | "error"; text: string } | null>(null);
  const noteIn = (card: "who" | "allow") => (note?.card === card ? <Notice tone={note.tone}>{note.text}</Notice> : null);

  const loadProfile = useCallback(() => {
    let gone = false;
    api.call("getMyProfile").then((p) => !gone && setProfile(p), () => !gone && setProfileFailed(true));
    return () => { gone = true; };
  }, [api]);
  useEffect(loadProfile, [loadProfile]);

  const setAudience = async (key: "visits" | "takes" | "plans", v: Audience) => {
    setNote(null);
    try {
      setProfile(await api.call("updateMyProfile", { body: { privacy: { [key]: v } } }));
      setNote({ card: "who", tone: "success", text: "Saved." });
    } catch (e) {
      setNote({ card: "who", tone: "error", text: errorText(e) });
    }
  };
  const setHidden = async (v: boolean) => {
    setNote(null);
    try {
      setProfile(await api.call("updateMyProfile", { body: { privacy: { hideFromSearch: v } } }));
    } catch (e) {
      setNote({ card: "who", tone: "error", text: errorText(e) });
    }
  };
  const setConsent = async (type: ConsentType, v: boolean) => {
    setNote(null);
    const before = latest.get(type)?.granted;
    setTapped((t) => ({ ...t, [type]: v }));
    try {
      // A withdrawal is recorded against the words that were agreed to (docs/legal/07 rule 7).
      await answers.record({ type, granted: v, wordingVersion: v ? WORDING : latest.get(type)?.wordingVersion ?? WORDING, surface: "web.privacy" });
      setNote({ card: "allow", tone: "success", text: v ? onAgainNote(type, before) ?? "Thanks. You can change this any time." : "Done. We've stopped." });
    } catch (e) {
      setNote({ card: "allow", tone: "error", text: errorText(e) });
      // The answer may be on record even if the reply was lost: ask, so the switch shows the truth.
      await answers.reload();
    } finally {
      setTapped((t) => ({ ...t, [type]: undefined }));
    }
  };
  const opts = [{ value: "everyone", label: "Everyone" }, { value: "friends", label: "Friends" }, { value: "only_me", label: "Only me" }];

  return (
    <div className="c-wrap me-page">
      <div>
        <Text3 variant="title-1" as="h1">Privacy and your data</Text3>
        <Text3 variant="body" as="p" style={{ marginTop: 4 }}>You choose who sees what. Your budget, no-gos and allergies are never shown to your crew. They see vote totals without names, but in a small plan the totals can show how each person voted.</Text3>
      </div>
      {member && profile ? (
        <Panel id="who" title="Who sees what">
          <div className="c-stack">
            {(["visits", "takes", "plans"] as const).map((k) => (
              <div key={k}>
                <Text variant="label" as="p" style={{ marginBottom: 6 }}>{k === "visits" ? "Places you've been" : k === "takes" ? "Your takes" : "Plans you're in"}</Text>
                <SegmentedControl label={`Who sees ${k}`} value={profile.privacy[k]} onChange={(v) => void setAudience(k, v as Audience)} options={opts} />
              </div>
            ))}
            {noteIn("who")}
          </div>
          {/* The page's one switch, to the card's edges. */}
          <div style={{ margin: "-8px -16px -16px" }}>
            <ListRow title="Hide me from search" subtitle={`${stateWords(profile.privacy.hideFromSearch)} People can still add you with your plan link or code.`} toggle={{ checked: profile.privacy.hideFromSearch, onChange: (v) => void setHidden(v) }} />
          </div>
        </Panel>
      ) : member && !(state.status === "signed-in" && state.me.deleteAt) ? (
        <Panel id="who" title="Who sees what">
          {profileFailed ? (
            <div className="c-stack" style={{ gap: "0.625rem" }}>
              <Notice tone="error">We couldn&apos;t load who sees what.</Notice>
              <div><Button variant="secondary" size="sm" onClick={() => { setProfileFailed(false); loadProfile(); }}>Try again</Button></div>
            </div>
          ) : <div role="status"><Text variant="body" color="muted" as="p">Loading your choices…</Text></div>}
        </Panel>
      ) : null}
      <PrivacyConsents answers={answers} />
      <section id="allow" aria-label="What else you allow">
        {answers.status === "failed" ? (
          // The same answers, so the same error: it stands once, above, with its button (F19).
          <><GroupHead>What else you allow</GroupHead><Text3 variant="footnote" as="p" className="lg3-f">These didn&apos;t load either.</Text3></>
        ) : (
          <ListGroup header="What else you allow" footer="Each one is separate. Saying no never stops you using Plansy.">
            {CONSENTS.map((c) => {
              if (answers.status !== "ready") return <ListRow key={c.type} title={c.label} subtitle={c.description} />;
              const kept = latest.get(c.type)?.granted;
              return <ListRow key={c.type} title={c.label} subtitle={`${stateWords(kept)} ${c.description}`} toggle={{ checked: (tapped[c.type] ?? kept) === true, onChange: (v) => void setConsent(c.type, v) }} />;
            })}
          </ListGroup>
        )}
        {note?.card === "allow" ? <div className="me-after">{noteIn("allow")}</div> : null}
      </section>
      {state.status === "signed-in" && !state.me.deleteAt ? (
        <Panel id="devices" title="Signed-in devices">
          <SignOutEverywhere />
        </Panel>
      ) : null}
      <Panel id="rights" title="Your rights" note="Under the Kenya Data Protection Act 2019.">
        <ul className="c-stack" style={{ margin: 0, paddingLeft: "1.25rem", gap: "0.375rem" }}>
          <li><Text variant="body" as="span">See the data we hold about you, and get a copy.</Text></li>
          <li><Text variant="body" as="span">Correct anything that's wrong.</Text></li>
          <li><Text variant="body" as="span">Delete your account. We remove it within 14 days.</Text></li>
          <li><Text variant="body" as="span">Object to, or withdraw consent for, any use above.</Text></li>
          <li><Text variant="body" as="span">Complain to the Office of the Data Protection Commissioner.</Text></li>
        </ul>
        <div style={{ marginTop: "1rem" }}>
          <DataRights parties={parties} />
        </div>
      </Panel>
    </div>
  );
}
