"use client";
// Privacy (screen 45): who sees what, each consent with its own switch, and your rights under the
// Kenya Data Protection Act 2019, with download and delete on the API's privacy routes (B37r).
// Copied from src/consumer/me/Privacy.tsx (B18), which this part may not edit; that file is now
// unused and can be deleted by its owner.
import { useEffect, useState } from "react";
import type { ResponseOf } from "@tonightly/contracts";
import { Notice, SegmentedControl, Text, Toggle } from "@tonightly/ui-web";
import { Card } from "@/src/consumer/plan/PlanSections";
import { errorText, useSession } from "@/src/consumer/session/SessionProvider";
import { DataRights } from "./DataRights";

type Profile = ResponseOf<"getMyProfile">;
type ConsentType = ResponseOf<"listConsents">["consents"][number]["type"];
type Audience = "everyone" | "friends" | "only_me";

const WORDING = "web-2026-11-30";
// C-AI v1 (docs/legal/07, DRAFT for the advocate): the words, so a person reads them before turning it
// on. The web Ask page reads our own listings and sends nothing to an AI provider, so there is no ask
// before it; this switch is where a person gives, or withdraws, the answer the app's Ask also reads.
const AI_WORDING = "c-ai-1";
const AI_WORDS = "Tilly is an AI. To answer you, Plansy sends the words of your Ask, typed or spoken, to an AI provider, a company we pay to run it. We don't send your name or phone number. We keep your Asks for 90 days. If you say no, nothing you type or say is sent to an AI provider. Off: Tilly answers from our own listings only.";
const CONSENTS: Array<{ type: ConsentType; label: string; description: string; wording?: string }> = [
  { type: "ai_chat", label: "Let Tilly use AI to answer you", description: AI_WORDS, wording: AI_WORDING },
  { type: "location", label: "Location", description: "Show what's near you and travel times. Only while you use Tonightly." },
  { type: "notifications", label: "Notifications", description: "Votes closing, “It's on”, reminders on the day." },
  { type: "whatsapp_reminders", label: "WhatsApp reminders", description: "Plan reminders on WhatsApp on the day of a plan." },
  { type: "personalisation", label: "Suggestions for you", description: "Use your saves and plans to pick what to show first." },
  { type: "sensitive_profile", label: "Allergies, diet and faith rules", description: "Keep them so plans never suggest the wrong place. Switching this off deletes them at once." },
  { type: "marketing", label: "News from Tonightly", description: "Now and then: new features and city guides." },
];

export function PrivacyScreen() {
  const { state, api } = useSession();
  const member = state.status === "signed-in" && state.me.kind === "member";
  const [profile, setProfile] = useState<Profile | null>(null);
  const [granted, setGranted] = useState<Partial<Record<ConsentType, boolean>>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    api.call("getMyProfile").then((p) => !gone && setProfile(p), () => undefined);
    api.call("listConsents").then((r) => !gone && setGranted(Object.fromEntries(r.consents.map((c) => [c.type, c.granted]))), () => undefined);
    return () => { gone = true; };
  }, [api]);

  const setAudience = async (key: "visits" | "takes" | "plans", v: Audience) => {
    setError(null);
    try {
      setProfile(await api.call("updateMyProfile", { body: { privacy: { [key]: v } } }));
      setSaved("Saved.");
    } catch (e) {
      setError(errorText(e));
    }
  };
  const setHidden = async (v: boolean) => {
    setError(null);
    try {
      setProfile(await api.call("updateMyProfile", { body: { privacy: { hideFromSearch: v } } }));
    } catch (e) {
      setError(errorText(e));
    }
  };
  const setConsent = async (type: ConsentType, v: boolean) => {
    setError(null);
    const before = granted[type];
    setGranted((g) => ({ ...g, [type]: v }));
    try {
      const wordingVersion = CONSENTS.find((c) => c.type === type)?.wording ?? WORDING;
      await api.call("recordConsent", { body: { type, granted: v, wordingVersion, surface: "web.privacy" } });
      setSaved(v ? "Thanks. You can change this any time." : "Done. We've stopped.");
    } catch (e) {
      setGranted((g) => ({ ...g, [type]: before ?? false }));
      setError(errorText(e));
    }
  };
  const opts = [{ value: "everyone", label: "Everyone" }, { value: "friends", label: "Friends" }, { value: "only_me", label: "Only me" }];

  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", maxWidth: 640 }}>
      <div>
        <Text variant="title-1" as="h1">Privacy and your data</Text>
        <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>You choose who sees what. Your budget, no-gos, allergies and votes are never shown to your crew.</Text>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : saved ? <Notice tone="success">{saved}</Notice> : null}
      {member && profile ? (
        <Card id="who" title="Who sees what">
          <div className="c-stack">
            {(["visits", "takes", "plans"] as const).map((k) => (
              <div key={k}>
                <Text variant="label" as="p" style={{ marginBottom: 6 }}>{k === "visits" ? "Places you've been" : k === "takes" ? "Your takes" : "Plans you're in"}</Text>
                <SegmentedControl label={`Who sees ${k}`} value={profile.privacy[k]} onChange={(v) => void setAudience(k, v as Audience)} options={opts} />
              </div>
            ))}
            <Toggle checked={profile.privacy.hideFromSearch} onChange={(v) => void setHidden(v)} label="Hide me from search" description="People can still add you with your plan link or code." />
          </div>
        </Card>
      ) : null}
      <Card id="consents" title="What you allow" note="Each one is separate. Saying no never stops you using Tonightly.">
        <div className="c-stack">
          {CONSENTS.map((c) => <Toggle key={c.type} checked={!!granted[c.type]} onChange={(v) => void setConsent(c.type, v)} label={c.label} description={c.description} />)}
        </div>
      </Card>
      <Card id="rights" title="Your rights" note="Under the Kenya Data Protection Act 2019.">
        <ul className="c-stack" style={{ margin: 0, paddingLeft: "1.25rem", gap: "0.375rem" }}>
          <li><Text variant="body" as="span">See the data we hold about you, and get a copy.</Text></li>
          <li><Text variant="body" as="span">Correct anything that's wrong.</Text></li>
          <li><Text variant="body" as="span">Delete your account. We remove it within 14 days.</Text></li>
          <li><Text variant="body" as="span">Object to, or withdraw consent for, any use above.</Text></li>
          <li><Text variant="body" as="span">Complain to the Office of the Data Protection Commissioner.</Text></li>
        </ul>
        <div style={{ marginTop: "1rem" }}>
          <DataRights />
        </div>
      </Card>
    </div>
  );
}
