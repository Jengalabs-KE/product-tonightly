"use client";
// The public page has no such Take for a visitor. The sign-in lives in the browser, so a Take for friends (or only for
// its writer) is asked for again here as the person signed in: our API decides who may see it. Everyone else gets the
// same "not found" as for a Take that never was, so the page never says that a hidden one exists.
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, ErrorState, Skeleton, Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import { API_URL } from "@/src/consumer/lib/config";
import { useSession } from "@/src/consumer/session/SessionProvider";
import NotFound from "../../not-found";
import { TakePageSkeleton } from "../_components/Skeletons";
import { TakeArticle, TakeImg, type TakePhoto } from "../_components/TakeArticle";
import { fetchPhotoAs, loadTakeAs, UUID, type TakeLoad, loadTargetName } from "../_lib/takes";

type GetToken = (refused?: string) => Promise<string | null>;

export default function TakeNotFound() {
  const { state, getToken } = useSession();
  const { takeId } = useParams<{ takeId: string }>();
  if (!takeId || !UUID.test(takeId)) return <NotFound />;
  if (state.status === "loading") return <TakePageSkeleton />;
  if (state.status === "signed-out") {
    return (
      <>
        <NotFound />
        <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", alignItems: "center", textAlign: "center" }}>
          <Text variant="body" color="text-2" as="p">Some Takes are only for friends. If a friend sent you this one, sign in to open it.</Text>
          <ButtonLink href={`/sign-in?next=${encodeURIComponent(`/takes/${takeId}`)}`} variant="secondary">Sign in</ButtonLink>
        </div>
      </>
    );
  }
  // Keyed by person: what one person opened never stays for the next.
  return <TakeFor key={`${state.me.id}:${takeId}`} takeId={takeId} getToken={getToken} />;
}

function TakeFor({ takeId, getToken }: { takeId: string; getToken: GetToken }) {
  const [r, setR] = useState<TakeLoad | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    if (r?.kind === "ok") void loadTargetName(r.take.target, API_URL).then((x) => { if (!gone) setName(x); });
    return () => { gone = true; };
  }, [r]);
  useEffect(() => {
    let gone = false;
    void loadTakeAs(takeId, API_URL, getToken).then((x) => { if (!gone) setR(x); });
    return () => { gone = true; };
  }, [takeId, getToken, attempt]);
  if (!r) return <TakePageSkeleton />;
  if (r.kind === "not_found") return <NotFound />;
  if (r.kind === "error") {
    return (
      <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "2rem" }} data-testid="take-error">
        <Text variant="title-2" as="h1">We can&apos;t load this Take right now</Text>
        <ErrorState kind="broke" />
        <div><Button variant="secondary" onClick={() => { setR(null); setAttempt((n) => n + 1); }}>Try again</Button></div>
      </div>
    );
  }
  return <TakeArticle take={r.take} name={name} photo={(p) => <PhotoFor photo={p} getToken={getToken} />} />;
}

/** One photo, asked for with the person's sign-in (an img tag can't send it) and held in this page only. */
function PhotoFor({ photo, getToken }: { photo: TakePhoto; getToken: GetToken }) {
  const [url, setUrl] = useState<string | "failed" | null>(null);
  useEffect(() => {
    let gone = false;
    let made: string | null = null;
    fetchPhotoAs(photo.src, getToken).then(
      (blob) => {
        if (gone) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      },
      () => { if (!gone) setUrl("failed"); },
    );
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [photo.src, getToken]);
  if (url === "failed") return <Text variant="caption" color="muted" as="p">This photo didn&apos;t load.</Text>;
  return url ? <TakeImg src={url} alt={photo.alt} /> : <Skeleton width="100%" height={160} />;
}
