"use client";
// Me (prototype v3 `me` and `me-theme`, pb6; screens 40, 44 basics): the profile row, the Want to go count, Appearance,
// Low data, Privacy and consents, then name and handle, "I'm under 18", signed-in devices and sign out.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconTile, ListGroup, ListRow, Text as Text3 } from "@tonightly/ui-web/v2";
import type { ResponseOf } from "@tonightly/contracts";
import { Avatar, Button, Notice, Skeleton, Text, TextField, Toggle } from "@tonightly/ui-web";
import { useLowData } from "../components/LowDataSwitch";
import { applyLowData, readChoice, resolveLowData, saveDataSignal, writeChoice } from "../lib/lowData";
import { ago } from "../lib/format";
// Straight from the kit: through PlanSections this page would load the whole plan screen's code.
import { OldCard as Card } from "../plan/kit";
import { PlanRow } from "../plus/PlanRow";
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
  const [msg, setMsg] = useState<{ tone: "success" | "error" | "dusk"; text: string } | null>(null);
  const [blank, setBlank] = useState<{ firstName?: string; handle?: string }>({});
  // Me renders only in the browser (after the session loads), so reading storage here is safe.
  const [theme, setTheme] = useState<Theme>(() => (typeof window === "undefined" ? "system" : readTheme()));
  const [sessions, setSessions] = useState<Sess[] | null>(null);
  const [saves, setSaves] = useState<{ n?: number; failed?: boolean }>({});
  const router = useRouter();
  const lowData = useLowData();

  useEffect(() => {
    let gone = false;
    api.call("listSessions").then((r) => !gone && setSessions(r.sessions), () => !gone && setSessions([]));
    // Saves are members only: a guest gets no Want to go row, rather than a "–" that looks like an error.
    if (me?.kind === "member") api.call("listSaves", { query: { things: "1" } }).then((r) => !gone && setSaves({ n: r.saves.length }), () => !gone && setSaves({ failed: true }));
    return () => { gone = true; };
  }, [api, me?.kind]);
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
      if (Object.keys(body).length === 0) return setMsg({ tone: "dusk", text: "Nothing to save: you haven't changed anything." });
      setMe(await api.call("updateMe", { body }));
      setMsg({ tone: "success", text: "Saved." });
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    } finally {
      setSaving(false);
    }
  };
  const setUnder18 = async (v: boolean) => {
    try {
      setMe(await api.call("updateMe", { body: { saidUnder18: v } }));
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    }
  };
  const end = async (id: string) => {
    try {
      await api.call("endSession", { params: { sessionId: id } });
      setSessions((s) => (s ?? []).filter((x) => x.id !== id));
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    }
  };

  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", maxWidth: 640 }}>
      <Text3 variant="large-title" as="h1">Me</Text3>
      <ListGroup>
        <div className="li3" data-testid="me-card">
          <Avatar name={me.firstName ?? "You"} size={56} decorative />
          <span className="tt">
            <Text3 variant="title-3" as="p">{me.firstName ?? "You"}</Text3>
            <Text3 variant="footnote" color="muted" as="p">{[me.handle ? `@${me.handle}` : me.kind === "guest" ? "Guest account from a plan link" : null, me.createdAt ? `Joined ${new Date(me.createdAt).toLocaleDateString("en-KE", { month: "short", year: "numeric", timeZone: "Africa/Nairobi" })}` : null].filter(Boolean).join(" · ")}</Text3>
          </span>
        </div>
      </ListGroup>
      <ListGroup lead>
        {me.kind === "member" ? <ListRow title="Want to go" value={countText(saves)} lead={<IconTile icon="bookmark-simple" />} accessory="chevron" onClick={() => router.push("/me/want-to-go")} /> : null}
        <ListRow title="Plans" lead={<IconTile icon="calendar-check" color="warning" />} accessory="chevron" onClick={() => router.push("/plans")} />
        <ListRow title="Takes" subtitle="What friends said, and your own" lead={<IconTile icon="chat-circle-text" color="accent" />} accessory="chevron" onClick={() => router.push("/takes")} />
        <ListRow title="Seen" subtitle="New Takes from your people" lead={<IconTile icon="eyes" color="text-muted" />} accessory="chevron" onClick={() => router.push("/seen")} />
        <ListRow title="Save a place from a link" subtitle="Saw it on TikTok or Instagram? Paste the link." lead={<IconTile icon="export" color="accent" />} accessory="chevron" onClick={() => router.push("/save-link")} />
      </ListGroup>
      <ListGroup header="Appearance" footer="System follows this device's own light or dark setting. Dark is grey, never black.">
        {THEMES.map((t) => (
          <ListRow key={t.value} title={t.label} subtitle={t.note} accessory={theme === t.value ? "tick" : undefined} onClick={() => { setTheme(t.value); applyTheme(t.value); }} />
        ))}
      </ListGroup>
      <ListGroup header="Settings" lead>
        <ListRow title="Low data" subtitle={lowData && readChoice() === null && saveDataSignal() ? "On because your browser asks to save data." : "No photos until you tap; art stays"} lead={<IconTile icon="wifi-slash" color="switch-on" />} toggle={{ checked: lowData, onChange: setLow }} />
        <ListRow title="Privacy and consents" subtitle="Contacts, location, health facts, Tilly and your data" lead={<IconTile icon="lock-simple" />} accessory="chevron" onClick={() => router.push("/me/privacy#consents")} />
      </ListGroup>
      {me.kind === "guest" ? <Notice tone="dusk">You joined from a plan link. Get the app with the same number and your plans come with you.</Notice> : null}
      {me.kind === "member" ? <PlanRow /> : null}
      <Card id="profile" title="Your profile">
        <form className="c-stack" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <TextField label="First name" error={blank.firstName} value={firstName} onChange={(e) => { setFirstName(e.target.value); setMsg(null); setBlank((b) => ({ ...b, firstName: undefined })); }} maxLength={40} autoComplete="given-name" />
          {me.kind === "member" ? <TextField label="Handle" hint="3 to 30 letters, numbers, dots or underscores." error={blank.handle} value={handle} onChange={(e) => { setHandle(e.target.value.toLowerCase()); setMsg(null); setBlank((b) => ({ ...b, handle: undefined })); }} maxLength={30} pattern="[a-z0-9_.]{3,30}" /> : null}
          <Toggle checked={me.saidUnder18 ?? false} onChange={(v) => void setUnder18(v)} label="I'm under 18" description="Turn this on and we leave out 18+ and 21+ places for you." />
          <div className="c-wrap-row"><Button type="submit" size="sm" loading={saving}>Save</Button></div>
          {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
        </form>
      </Card>
      <Card id="devices" title="Signed in on" note="Sign out anywhere you don't recognise.">
        <ul className="c-stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: "0.5rem" }}>
          {sessions === null ? (
            // This browser is always one of them: hold its row until the list lands.
            <li className="c-soft" data-testid="devices-loading" role="progressbar" aria-label="Loading your devices" aria-busy="true" style={{ padding: "0.625rem 0.875rem", minHeight: 62, display: "flex", flexDirection: "column", justifyContent: "center", gap: 8 }}>
              <Skeleton width="45%" height={14} />
              <Skeleton width="65%" height={12} />
            </li>
          ) : sessions.map((s) => (
            <li key={s.id} className="c-row-between c-soft" style={{ padding: "0.625rem 0.875rem" }}>
              <span>
                <Text variant="label" as="span" style={{ display: "block" }}>{s.platform === "ios" ? "iPhone" : s.platform === "android" ? "Android" : "Web browser"}{s.current ? " (this one)" : ""}</Text>
                <Text variant="caption" color="muted" as="span">Signed in with {s.method} · used {ago(s.lastUsedAt) ?? "recently"}</Text>
              </span>
              {!s.current ? <Button size="xs" variant="ghost" onClick={() => end(s.id)}>Sign out</Button> : null}
            </li>
          ))}
        </ul>
      </Card>
      <div className="c-wrap-row" style={{ justifyContent: "space-between" }}>
        <Link href="/me/privacy" className="tn-t-label" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>Privacy and your data</Link>
        <Button variant="ghost" size="sm" onClick={async () => { await signOut(); window.location.assign("/"); }}>Sign out</Button>
      </div>
    </div>
  );
}
