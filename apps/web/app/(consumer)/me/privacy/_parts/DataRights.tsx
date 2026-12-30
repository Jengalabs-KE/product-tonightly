"use client";
// Download my data and delete my account (screen 45, "Your rights"), on the API's privacy routes.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Notice, Text, TextField, Toggle } from "@tonightly/ui-web";
import { errorText, useSession } from "@/src/consumer/session/SessionProvider";
import { mustAskTerms } from "@/src/consumer/session/termsNote";
import { deletionDay, rights, storedToken, type DeletionStatus } from "./rights-api";

type Load = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; status: DeletionStatus };

/** Kept Takes keep their photos (private.photos_of_left_takes), so the words say so, as the phone's do. */
export const KEEP_TAKES = `They stay as "former user", with no name, profile photo or link to you. Photos you put in them stay too. Off: they are deleted.`;
export const keptTakes = (keep: boolean) =>
  keep ? ` Your Takes stay public as "former user", with no name or profile photo. Photos you put in them stay too.` : " Your Takes will be deleted too.";

/**
 * What deletion does today: private.delete_account, the sign-outs the request makes, the hand-over of plans
 * (plans/organiser-gone.ts) and a host's party (private.party_host_gone). `parties`: the PARTIES setting.
 */
export function DeleteScope({ parties = false }: { parties?: boolean }) {
  return (
    <Text variant="body" as="p">
      We sign you out on your other devices now. After 7 days we delete your account, profile, plans you alone are in, votes, messages,
      saves, private answers and contact matches. Plans with other members stay for them. If you organise one, someone
      else in it takes over now and everyone in it is told; you don't get it back if you keep your account. If none of the others can take it over, it is called off when your account is deleted. Plans where everyone else only used the link are deleted.
      {parties ? " A party you host that others have joined or answered stays for them. If it is still to come, it is called off when your account is deleted, and those coming are told. Your answer to a party, with your first name, stays on its guest list until your account is deleted." : ""}{" "}
      Your part of a shared bill stays for the others, without your name. Things you typed for others, such as a note on a suggestion or a friend's name, can stay in their plans. We also keep some records, such as booking and payment records, proof of your consents, and reports of abuse.
      Until then you can sign in again and keep your account.
    </Text>
  );
}

export function DataRights({ parties = false }: { parties?: boolean }) {
  const { api, state, accountId, setMe, signOut } = useSession();
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [downloading, setDownloading] = useState(false);
  const [downloadNote, setDownloadNote] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [keepTakes, setKeepTakes] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [justScheduled, setJustScheduled] = useState(false);

  /** A fresh token: any typed call refreshes it first when it is about to expire. */
  const token = useCallback(async (): Promise<string> => {
    await api.call("getMe").catch(() => undefined);
    const t = storedToken();
    if (!t) throw new Error("signed out");
    return t;
  }, [api]);

  const refresh = useCallback(async () => {
    setLoad({ kind: "loading" });
    try {
      setLoad({ kind: "ready", status: await rights.deletionStatus(await token()) });
    } catch (e) {
      setLoad({ kind: "error", message: errorText(e) });
    }
  }, [token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const download = async () => {
    setDownloading(true);
    setDownloadNote(null);
    try {
      const { blob, fileName } = await rights.download(await token());
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setDownloadNote({ tone: "success", text: `Your file is downloading: ${fileName}. It holds only your own data.` });
    } catch (e) {
      setDownloadNote({ tone: "error", text: errorText(e) });
    } finally {
      setDownloading(false);
    }
  };

  const requestDeletion = async () => {
    setBusy(true);
    setActionError(null);
    try {
      const status = await rights.requestDeletion(await token(), keepTakes);
      setLoad({ kind: "ready", status });
      setJustScheduled(true);
      setConfirming(false);
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const cancelDeletion = async () => {
    const { me } = state;
    setBusy(true);
    setActionError(null);
    try {
      setLoad({ kind: "ready", status: await rights.cancelDeletion(await token()) });
      setJustScheduled(false);
      setActionError(null);
      if (!me || accountId() !== me.id) return;
      // Kept: the rest of the site opens again, and a terms tick that waited is sent (TermsLater.tsx).
      setMe({ ...me, deleteAt: null });
      // The API has no answer to the terms: sign-in's own step asks, then comes back here.
      if (mustAskTerms(me.id)) router.push(`/sign-in?next=${encodeURIComponent("/me/privacy#rights")}`);
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    await signOut();
    router.push("/");
  };

  return (
    <div className="c-stack">
      <div>
        <Text variant="label" as="p">Download my data</Text>
        <Text variant="caption" color="muted" as="p" style={{ marginTop: 2 }}>A zip with everything we hold that is yours: account, plans, votes, messages, Takes and consents. Never anyone else's.</Text>
        <div style={{ marginTop: "0.625rem" }}>
          <Button variant="secondary" size="sm" loading={downloading} onClick={() => void download()}>
            {downloading ? "Preparing your file…" : "Download my data"}
          </Button>
        </div>
        {downloadNote ? <div style={{ marginTop: "0.625rem" }}><Notice tone={downloadNote.tone}>{downloadNote.text}</Notice></div> : null}
      </div>

      <div>
        <Text variant="label" as="p">Delete my account</Text>
        {load.kind === "loading" ? (
          <Text variant="caption" color="muted" as="p" style={{ marginTop: 2 }} aria-busy>Checking your account…</Text>
        ) : load.kind === "error" ? (
          <div className="c-stack" style={{ marginTop: "0.5rem", gap: "0.5rem", alignItems: "flex-start" }}>
            <Notice tone="error">{load.message}</Notice>
            <Button variant="ghost" size="sm" icon="arrow-clockwise" onClick={() => void refresh()}>Try again</Button>
          </div>
        ) : load.status.scheduled && load.status.deleteAt ? (
          <div className="c-stack" style={{ marginTop: "0.5rem", gap: "0.625rem", alignItems: "flex-start" }}>
            <Notice tone="warning">
              <b>Your account will be deleted on {deletionDay(load.status.deleteAt)}.</b>{" "}
              {justScheduled
                ? `You've been signed out on your other devices. Changed your mind? Tap Keep my account. Until ${deletionDay(load.status.deleteAt)} you can also sign in again with your number and keep it.`
                : "Changed your mind? Tap Keep my account before then."}
              {keptTakes(load.status.keepTakes)}
            </Notice>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <Button variant="primary" size="sm" loading={busy} onClick={() => void cancelDeletion()}>Keep my account</Button>
              {justScheduled ? <Button variant="ghost" size="sm" disabled={busy} onClick={() => void leave()}>Sign me out</Button> : null}
            </div>
          </div>
        ) : confirming ? (
          <div className="c-stack" style={{ marginTop: "0.5rem", gap: "0.75rem" }}>
            <DeleteScope parties={parties} />
            <Toggle checked={keepTakes} onChange={setKeepTakes} label="Keep my Takes public" description={KEEP_TAKES} />
            <TextField label="Type DELETE to confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" maxLength={6} />
            {actionError ? <Notice tone="error">{actionError}</Notice> : null}
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <Button variant="danger" size="sm" loading={busy} disabled={typed.trim().toUpperCase() !== "DELETE"} onClick={() => void requestDeletion()}>Delete my account</Button>
              <Button variant="ghost" size="sm" onClick={() => { setConfirming(false); setTyped(""); setActionError(null); }}>Cancel</Button>
            </div>
          </div>
        ) : (
          <div style={{ marginTop: "0.5rem" }}>
            <Text variant="caption" color="muted" as="p">We delete it after 7 days, well within the 14 days the law asks. Until then you can sign in again and keep it.</Text>
            <div style={{ marginTop: "0.625rem" }}>
              <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>Delete my account…</Button>
            </div>
          </div>
        )}
        {actionError && !confirming ? <div style={{ marginTop: "0.5rem" }}><Notice tone="error">{actionError}</Notice></div> : null}
      </div>
    </div>
  );
}
