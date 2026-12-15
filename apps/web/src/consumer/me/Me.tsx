"use client";
// Me (screens 40, 44 basics): name and handle, 18+ answer, theme, signed-in devices, sign out.
import { useEffect, useState } from "react";
import Link from "next/link";
import type { ResponseOf } from "@tonightly/contracts";
import { Avatar, Button, Notice, SegmentedControl, Text, TextField, Toggle } from "@tonightly/ui-web";
import { LowDataSwitch } from "../components/LowDataSwitch";
import { ago } from "../lib/format";
import { Card } from "../plan/PlanSections";
import { PlanRow } from "../plus/Plus";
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

export function Me() {
  const { state, api, signOut, setMe } = useSession();
  const me = state.status === "signed-in" ? state.me : null;
  const [firstName, setFirstName] = useState(me?.firstName ?? "");
  const [handle, setHandle] = useState(me?.handle ?? "");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  // Me renders only in the browser (after the session loads), so reading storage here is safe.
  const [theme, setTheme] = useState<Theme>(() => (typeof window === "undefined" ? "system" : readTheme()));
  const [sessions, setSessions] = useState<Sess[]>([]);

  useEffect(() => {
    let gone = false;
    api.call("listSessions").then((r) => !gone && setSessions(r.sessions), () => undefined);
    return () => { gone = true; };
  }, [api]);
  if (!me) return null;

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const body: { firstName?: string; handle?: string } = {};
      if (firstName.trim() && firstName.trim() !== me.firstName) body.firstName = firstName.trim();
      if (handle.trim() && handle.trim() !== me.handle) body.handle = handle.trim().toLowerCase();
      if (Object.keys(body).length) setMe(await api.call("updateMe", { body }));
      setMsg({ tone: "success", text: "Saved." });
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    } finally {
      setSaving(false);
    }
  };
  const set18 = async (v: boolean) => {
    try {
      setMe(await api.call("updateMe", { body: { declared18Plus: v } }));
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    }
  };
  const end = async (id: string) => {
    try {
      await api.call("endSession", { params: { sessionId: id } });
      setSessions((s) => s.filter((x) => x.id !== id));
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    }
  };

  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", maxWidth: 640 }}>
      <div className="c-wrap-row" style={{ gap: "1rem" }}>
        <Avatar name={me.firstName ?? "You"} size={64} decorative />
        <div>
          <Text variant="title-1" as="h1">{me.firstName ?? "You"}</Text>
          <Text variant="body" color="muted" as="p">{me.handle ? `@${me.handle}` : me.kind === "guest" ? "Guest account from a plan link" : "Member"}</Text>
        </div>
      </div>
      {me.kind === "guest" ? <Notice tone="dusk">You joined from a plan link. Get the app with the same number and your plans come with you.</Notice> : null}
      {me.kind === "member" ? <PlanRow /> : null}
      <Card id="profile" title="Your profile">
        <form className="c-stack" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <TextField label="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={40} autoComplete="given-name" />
          {me.kind === "member" ? <TextField label="Handle" hint="3 to 30 letters, numbers, dots or underscores." value={handle} onChange={(e) => setHandle(e.target.value.toLowerCase())} maxLength={30} pattern="[a-z0-9_.]{3,30}" /> : null}
          <Toggle checked={me.declared18Plus} onChange={(v) => void set18(v)} label="I'm 18 or older" description="Bars and clubs that are 18+ only show to people who say they are." />
          <div className="c-wrap-row"><Button type="submit" size="sm" loading={saving}>Save</Button></div>
          {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
        </form>
      </Card>
      <Card id="want-to-go" title="Want to go" note="Saw a place on TikTok or Instagram? Paste the link and save it.">
        <div className="c-wrap-row"><Link href="/save-link" className="tn-t-label" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>Paste a link</Link></div>
      </Card>
      <Card id="look" title="Look">
        <LowDataSwitch />
        <SegmentedControl label="Theme" value={theme} onChange={(v) => { setTheme(v as Theme); applyTheme(v as Theme); }} options={[{ value: "system", label: "Device" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
      </Card>
      <Card id="devices" title="Signed in on" note="Sign out anywhere you don't recognise.">
        <ul className="c-stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: "0.5rem" }}>
          {sessions.map((s) => (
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
