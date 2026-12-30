"use client";
// Me (prototype v3 `me` and `me-theme`, pb6; screens 40, 44 basics): the profile row, the Want to go count, Appearance,
// Low data, "I'm under 18", Privacy and consents, then name and handle, signed-in devices and sign out.
// One edge, one switch and one letter style on the whole page (design review F18, F21).
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar, Button, Field, IconTile, ListGroup, ListRow, Notice, Skeleton, Text } from "@tonightly/ui-web/v2";
import type { ResponseOf } from "@tonightly/contracts";
import { useLowData } from "../components/LowDataSwitch";
import { applyLowData, readChoice, resolveLowData, saveDataSignal, writeChoice } from "../lib/lowData";
import { ago } from "../lib/format";
import { plusHref } from "../plus/PlanRow";
import { GroupHead, Panel, notDone } from "./parts";
import { errorText, useSession } from "../session/SessionProvider";

type Sess = ResponseOf<"listSessions">["sessions"][number];
type Theme = "system" | "light" | "dark";

function readTheme(): Theme {
  try {
    const t = localStorage.getItem("tn.theme");
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}
function applyTheme(t: Theme) {
  try {
    if (t === "system") localStorage.removeItem("tn.theme");
    else localStorage.setItem("tn.theme", t);
  } catch {
    // storage off: the choice lasts this page
  }
  if (t === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", t);
}

/** A row's count: the number, "–" when it failed (never a made-up number), nothing while it loads. */
export function countText(c: { n?: number; failed?: boolean }): string | undefined {
  if (c.n !== undefined) return String(c.n);
  return c.failed ? "–" : undefined;
}

const THEMES: Array<{ value: Theme; label: string; note: string }> = [
  { value: "system", label: "System", note: "Follows this device" },
  { value: "light", label: "Light", note: "Always light" },
  { value: "dark", label: "Dark", note: "Always dark" },
];

export function Me() {
  const { state, api, signOut, setMe } = useSession();
  const me = state.status === "signed-in" ? state.me : null;
  const [firstName, setFirstName] = useState(me?.firstName ?? "");
  const [handle, setHandle] = useState(me?.handle ?? "");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error" | "plain"; text: string } | null>(null);
  // What went wrong with a switch or a device is said in its own card, not down in the profile form.
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const [blank, setBlank] = useState<{ firstName?: string; handle?: string }>({});
  // Me renders only in the browser (after the session loads), so reading storage here is safe.
  const [theme, setTheme] = useState<Theme>(() => (typeof window === "undefined" ? "system" : readTheme()));
  const [sessions, setSessions] = useState<Sess[] | "failed" | null>(null);
  const [saves, setSaves] = useState<{ n?: number; failed?: boolean }>({});
  const router = useRouter();
  const lowData = useLowData();

  useEffect(() => {
    let gone = false;
    api.call("listSessions").then((r) => !gone && setSessions(r.sessions), () => !gone && setSessions("failed"));
    // Saves are members only: a guest gets no Want to go row, rather than a "–" that looks like an error.
    if (me?.kind === "member") api.call("listSaves", { query: { things: "1" } }).then((r) => !gone && setSaves({ n: r.saves.length }), () => !gone && setSaves({ failed: true }));
    return () => { gone = true; };
  }, [api, me?.kind]);
  const readDevices = () => {
    setSessions(null);
    api.call("listSessions").then((r) => setSessions(r.sessions), () => setSessions("failed"));
  };
  const setLow = (v: boolean) => {
    writeChoice(v ? "on" : "off");
    applyLowData(resolveLowData(v ? "on" : "off", saveDataSignal()));
  };
  if (!me) return null;

  const save = async () => {
    setMsg(null);
    // Neither can be taken off once set (the API has no way to), so say so instead of a "Saved." that isn't.
    const empty = {
      ...(me.firstName && !firstName.trim() ? { firstName: "Your first name can't be empty." } : {}),
      ...(me.handle && !handle.trim() ? { handle: "Your handle can't be empty. You can change it to another one." } : {}),
    };
    setBlank(empty);
    if (Object.keys(empty).length) return;
    setSaving(true);
    try {
      const body: { firstName?: string; handle?: string } = {};
      if (firstName.trim() && firstName.trim() !== me.firstName) body.firstName = firstName.trim();
      if (handle.trim() && handle.trim() !== me.handle) body.handle = handle.trim().toLowerCase();
      if (Object.keys(body).length === 0) return setMsg({ tone: "plain", text: "Nothing to save: you haven't changed anything." });
      setMe(await api.call("updateMe", { body }));
      setMsg({ tone: "success", text: "Saved." });
    } catch (e) {
      setMsg({ tone: "error", text: `${notDone(e, "We couldn't save your profile.", "Your profile may not be saved.")} ${errorText(e)} What you typed is still here.` });
    } finally {
      setSaving(false);
    }
  };
  const setUnder18 = async (v: boolean) => {
    setSettingsError(null);
    try {
      setMe(await api.call("updateMe", { body: { saidUnder18: v } }));
    } catch (e) {
      setSettingsError(`${notDone(e, "We couldn't change \"I'm under 18\".", "\"I'm under 18\" may not be changed.")} ${errorText(e)}`);
    }
  };
  const end = async (id: string) => {
    setDevicesError(null);
    try {
      await api.call("endSession", { params: { sessionId: id } });
      setSessions((s) => (Array.isArray(s) ? s.filter((x) => x.id !== id) : s));
    } catch (e) {
      setDevicesError(`That device may still be signed in. ${errorText(e)}`);
    }
  };

  const about = [
    me.handle ? `@${me.handle}` : me.kind === "guest" ? "Guest account from a plan link" : null,
    me.createdAt ? `Joined ${new Date(me.createdAt).toLocaleDateString("en-KE", { month: "short", year: "numeric", timeZone: "Africa/Nairobi" })}` : null,
  ].filter(Boolean).join(" · ");

  return (
    <div className="c-wrap me-page">
      <div>
        <Text variant="large-title" as="h1" style={{ marginBottom: 16 }}>Me</Text>
        <ListGroup>
          <div className="li3" data-testid="me-card">
            <Avatar person={{ name: me.firstName ?? "You" }} size={56} />
            <span className="tt">
              <Text variant="title-3" as="p">{me.firstName ?? "You"}</Text>
              <Text variant="footnote" color="muted" as="p">{about}</Text>
            </span>
          </div>
        </ListGroup>
      </div>
      <ListGroup lead>
        {me.kind === "member" ? <ListRow title="Want to go" value={countText(saves)} lead={<IconTile icon="bookmark-simple" />} accessory="chevron" onClick={() => router.push("/me/want-to-go")} /> : null}
        <ListRow title="Plans" lead={<IconTile icon="calendar-check" color="warning" />} accessory="chevron" onClick={() => router.push("/plans")} />
        <ListRow title="Takes" subtitle="What friends said, and your own" lead={<IconTile icon="chat-circle-text" color="accent" />} accessory="chevron" onClick={() => router.push("/takes")} />
        <ListRow title="Seen" subtitle="New Takes from your people" lead={<IconTile icon="eyes" color="text-muted" />} accessory="chevron" onClick={() => router.push("/seen")} />
        <ListRow title="Save a place from a link" subtitle="Saw it on TikTok or Instagram? Paste the link." lead={<IconTile icon="export" color="accent" />} accessory="chevron" onClick={() => router.push("/save-link")} />
        {me.kind === "member" ? <ListRow title="Plansy plan" value="Free" lead={<IconTile icon="star" color="text-muted" />} accessory="chevron" onClick={() => router.push(plusHref.plan)} /> : null}
      </ListGroup>
      {me.kind === "guest" ? <Notice>You joined from a plan link. Get the app with the same number and your plans come with you.</Notice> : null}
      <ListGroup header="Appearance" footer="System follows this device's own light or dark setting. Dark is grey, never black.">
        {THEMES.map((t) => (
          <ListRow key={t.value} title={t.label} subtitle={t.note} accessory={theme === t.value ? "tick" : undefined} onClick={() => { setTheme(t.value); applyTheme(t.value); }} />
        ))}
      </ListGroup>
      <section>
        <ListGroup header="Settings" lead>
          <ListRow title="Low data" subtitle={lowData && readChoice() === null && saveDataSignal() ? "On because your browser asks to save data." : "No photos until you tap; art stays"} lead={<IconTile icon="wifi-slash" color="switch-on" />} toggle={{ checked: lowData, onChange: setLow }} />
          <ListRow title="I'm under 18" subtitle="Turn this on and we leave out 18+ and 21+ places for you." lead={<IconTile icon="info" color="warning" />} toggle={{ checked: me.saidUnder18 ?? false, onChange: (v) => void setUnder18(v) }} />
          <ListRow title="Privacy and consents" subtitle="Contacts, location, health facts, Tilly and your data" lead={<IconTile icon="lock-simple" />} accessory="chevron" onClick={() => router.push("/me/privacy#consents")} />
        </ListGroup>
        {settingsError ? <div className="me-after"><Notice tone="error">{settingsError}</Notice></div> : null}
      </section>
      <Panel id="profile" title="Your profile">
        <form className="c-stack" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <Field label="First name" error={blank.firstName} value={firstName} onChange={(e) => { setFirstName(e.target.value); setMsg(null); setBlank((b) => ({ ...b, firstName: undefined })); }} maxLength={40} autoComplete="given-name" />
          {me.kind === "member" ? <Field label="Handle" hint="3 to 30 letters, numbers, dots or underscores." error={blank.handle} value={handle} onChange={(e) => { setHandle(e.target.value.toLowerCase()); setMsg(null); setBlank((b) => ({ ...b, handle: undefined })); }} maxLength={30} pattern="[a-z0-9_.]{3,30}" /> : null}
          {/* The kit's button does not submit a form, and Enter in a field must: its look, on a plain submit button. */}
          <div><button type="submit" className="btn sm" disabled={saving} aria-busy={saving || undefined}><span className="t-headline">Save</span></button></div>
          {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
        </form>
      </Panel>
      <section id="devices" aria-labelledby="devices-h">
        <GroupHead id="devices-h">Signed in on</GroupHead>
        {sessions === "failed" ? <Notice tone="error" title="We couldn't load your devices" action="Try again" onAction={readDevices}>You are still signed in here, and nothing was signed out.</Notice> : (
          <ListGroup footer="Sign out anywhere you don't recognise.">
            {sessions === null ? (
              // This browser is always one of them: hold its row until the list lands.
              <div className="li3" data-testid="devices-loading" role="progressbar" aria-label="Loading your devices" aria-busy="true" style={{ minHeight: 58 }}>
                <span className="tt" style={{ gap: 8 }}><Skeleton width="45%" height={14} /><Skeleton width="65%" height={12} /></span>
              </div>
            ) : sessions.map((d) => {
              const name = d.platform === "ios" ? "iPhone" : d.platform === "android" ? "Android" : "Web browser";
              return <ListRow key={d.id} title={`${name}${d.current ? " (this one)" : ""}`} subtitle={`Signed in with ${d.method} · used ${ago(d.lastUsedAt) ?? "recently"}`}
                accessory={d.current ? undefined : <Button size="sm" kind="plain" onClick={() => void end(d.id)}>Sign out</Button>} />;
            })}
          </ListGroup>
        )}
        {devicesError ? <div className="me-after"><Notice tone="error">{devicesError}</Notice></div> : null}
      </section>
      <ListGroup>
        <ListRow title="Privacy and your data" accessory="chevron" onClick={() => router.push("/me/privacy")} />
        <ListRow title="Sign out" danger onClick={() => void signOut().then(() => window.location.assign("/"))} />
      </ListGroup>
    </div>
  );
}
