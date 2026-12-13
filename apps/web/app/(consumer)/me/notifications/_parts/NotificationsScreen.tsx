"use client";
// Me > Notifications on the web (pb7; the phone's settings/Notifications.tsx): one master switch,
// quiet hours on top of our own 11pm to 9am, one switch per type grouped by class, each class with
// its limit (decisions #11 and #13, words from @tonightly/contracts), and what is always sent.
// A switch off means off on every channel (B24's rule).
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ApiCallError, NOTIFY_ALWAYS, NOTIFY_GROUP_WORDS, NOTIFY_GROUPS, quietWords, type RequestOf, type ResponseOf } from "@tonightly/contracts";
import { Button, Notice, SegmentedControl, Text, Toggle } from "@tonightly/ui-web";
import { Card } from "@/src/consumer/plan/PlanSections";
import { errorText, useSession } from "@/src/consumer/session/SessionProvider";

type Settings = ResponseOf<"getNotificationSettings">;
type Update = RequestOf<"updateNotificationSetting">["body"];

/** Quiet hours a person may add (minutes after midnight), on top of 23:00 to 09:00. Same as the phone. */
export const QUIET: Array<{ key: string; label: string; value: { from: number; to: number } | null }> = [
  { key: "ours", label: "Only ours", value: null },
  { key: "22", label: "From 10pm", value: { from: 22 * 60, to: 9 * 60 } },
  { key: "21", label: "From 9pm", value: { from: 21 * 60, to: 9 * 60 } },
  { key: "20", label: "From 8pm", value: { from: 20 * 60, to: 9 * 60 } },
];

export function quietKey(q: { from: number; to: number } | null): string {
  return QUIET.find((x) => JSON.stringify(x.value) === JSON.stringify(q))?.key ?? "ours";
}

type Load = { kind: "loading" } | { kind: "ready"; data: Settings } | { kind: "soon" } | { kind: "error"; text: string; offline: boolean };

export function NotificationsScreen({ initial }: { initial?: Load }) {
  const { api } = useSession();
  const [load, setLoad] = useState<Load>(initial ?? { kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSettings = useCallback(() => {
    let gone = false;
    api.call("getNotificationSettings").then(
      (data) => !gone && setLoad({ kind: "ready", data }),
      (e) => {
        if (gone) return;
        // The API mounts these routes with B09; until then the page says so instead of an error.
        if (e instanceof ApiCallError && e.code === "not_found") setLoad({ kind: "soon" });
        else setLoad({ kind: "error", text: errorText(e), offline: e instanceof ApiCallError && e.code === "network" });
      },
    );
    return () => { gone = true; };
  }, [api]);
  useEffect(() => (initial ? undefined : fetchSettings()), [fetchSettings, initial]);

  const update = async (type: string, body: Update) => {
    setBusy(true);
    setError(null);
    try {
      const data = await api.call("updateNotificationSetting", { params: { type }, body });
      setLoad({ kind: "ready", data });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", maxWidth: 640 }}>
      <div>
        <Text variant="title-1" as="h1">Notifications</Text>
        <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>What we send, and when. We keep it to what matters for your plans.</Text>
      </div>
      {load.kind === "loading" ? (
        <div role="progressbar" aria-label="Loading your notification settings" aria-busy="true"><Text variant="body" color="muted" as="p">Loading…</Text></div>
      ) : load.kind === "soon" ? (
        <Notice tone="plain">Notification settings open soon. Your phone&apos;s own settings can turn Plansy notifications off.</Notice>
      ) : load.kind === "error" ? (
        <div className="c-stack" style={{ gap: "0.625rem", alignItems: "flex-start" }} data-testid="notify-error">
          <Notice tone="error">{load.offline ? "You're offline, so we can't load your settings. Nothing changes until you're back." : load.text}</Notice>
          <Button variant="secondary" size="sm" onClick={() => { setLoad({ kind: "loading" }); fetchSettings(); }}>Try again</Button>
        </div>
      ) : (
        <Ready data={load.data} busy={busy} update={update} />
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Text variant="caption" color="muted" as="p">WhatsApp reminders go only to plans where you said yes to them. <Link href="/me/privacy">Privacy and your data</Link></Text>
    </div>
  );
}

function Ready({ data, busy, update }: { data: Settings; busy: boolean; update: (type: string, body: Update) => Promise<void> }) {
  return (
    <>
      <Card id="all" title="All notifications">
        {/* Off stops every channel (B24 also turns WhatsApp off); on turns both back on. */}
        <Toggle checked={data.all.push} disabled={busy} onChange={(v) => void update("all", v ? { push: true, whatsapp: true } : { push: false })}
          label="Notifications" description={data.all.push ? "On. Choose below what you get." : "Off. We won't send you plan updates, reminders or ideas. Sign-in codes still come by text message."} />
      </Card>
      <Card id="quiet" title="Quiet hours" note={`${quietWords(data.all.quietHours)} Messages about tonight's plan still come, from 3 hours before it until it's over.`}>
        <SegmentedControl label="Quiet hours" value={quietKey(data.all.quietHours)} options={QUIET.map((q) => ({ value: q.key, label: q.label }))}
          onChange={busy ? undefined : (k) => void update("all", { quietHours: QUIET.find((q) => q.key === k)?.value ?? null })} />
      </Card>
      {data.all.push ? NOTIFY_GROUPS.map((g) => {
        const types = data.types.filter((t) => t.group === g);
        if (!types.length) return null;
        return (
          <Card key={g} id={`group-${g}`} title={NOTIFY_GROUP_WORDS[g].title} note={NOTIFY_GROUP_WORDS[g].limit}>
            <div className="c-stack">
              {types.map((t) => <Toggle key={t.type} checked={t.push} disabled={busy} label={t.label} onChange={(v) => void update(t.type, v ? { push: true, whatsapp: true } : { push: false })} />)}
            </div>
          </Card>
        );
      }) : null}
      <Card id="always" title="Always sent" note="These still stop if you turn notifications off above, except sign-in codes.">
        <ul className="c-stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: "0.5rem" }}>
          {NOTIFY_ALWAYS.map((a) => (
            <li key={a.label}>
              <Text variant="label" as="span" style={{ display: "block" }}>{a.label}</Text>
              <Text variant="caption" color="muted" as="span">{a.why}</Text>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
