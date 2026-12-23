"use client";
// pt5: the testers' feedback button on every consumer page, and its form. The form is the one "Report
// a problem" uses. What is added by itself (screen and app version) is shown before sending.
import { useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Button, Notice, Sheet, Text } from "@tonightly/ui-web";
import {
  FEEDBACK_KEPT, FEEDBACK_MOODS, FEEDBACK_NOTE_MAX, FEEDBACK_PICTURE_HINT, FEEDBACK_QUESTION, FEEDBACK_SENT,
  feedbackAdds, feedbackPictureAllowed, type FeedbackMood, type FeedbackScreen,
} from "@tonightly/contracts";
import { ReportFields } from "../components/ReportFields";
import { sendError } from "../components/PlaceActions";
import { useSession } from "../session/SessionProvider";
import { shrinkPicture } from "./picture";
import { feedbackScreen } from "./screen";

export const WEB_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "0.0.0";

/** Above the phone tab bar; near the corner once the bar is gone (900px, consumer.css). */
const PLACE = {
  position: "fixed",
  left: "0.75rem",
  bottom: "calc(env(safe-area-inset-bottom) + clamp(1rem, (900px - 100vw) * 999, 5.25rem))",
  zIndex: 29,
} as const;

export default function FeedbackButton() {
  const path = usePathname() ?? "/";
  // The screen is the one the form was opened on.
  const [screen, setScreen] = useState<FeedbackScreen | null>(null);
  return (
    <>
      <div style={PLACE}>
        <Button size="sm" variant="secondary" onClick={() => setScreen(feedbackScreen(path))}>Feedback</Button>
      </div>
      <Sheet open={screen !== null} title="Feedback" onClose={() => setScreen(null)}>
        {screen ? <FeedbackForm screen={screen} onClose={() => setScreen(null)} /> : null}
      </Sheet>
    </>
  );
}

/** Mounted only while the sheet is open, so it starts clean each time. */
export function FeedbackForm({ screen, onClose }: { screen: FeedbackScreen; onClose: () => void }) {
  const { api } = useSession();
  const [words, setWords] = useState("");
  const [mood, setMood] = useState<FeedbackMood | null>(null);
  const [picture, setPicture] = useState<string | null>(null);
  const [unread, setUnread] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  if (done)
    return (
      <div className="c-stack">
        <Notice tone="success">{FEEDBACK_SENT}</Notice>
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </div>
    );

  const choose = async (chosen: File | undefined) => {
    if (!chosen) return;
    const small = await shrinkPicture(chosen);
    setPicture(small);
    setUnread(small === null);
  };
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.call("sendFeedback", {
        body: { screen, platform: "web", version: WEB_VERSION, words: words.trim(), ...(mood ? { mood } : {}), ...(picture ? { picture } : {}) },
      });
      setDone(true);
    } catch (e) {
      setError(sendError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <ReportFields
      wordsFirst
      note={{ label: FEEDBACK_QUESTION, value: words, onChange: setWords, max: FEEDBACK_NOTE_MAX }}
      // A second tap takes the mood off again: it is optional.
      choices={{ label: "Mood (optional)", options: FEEDBACK_MOODS, selected: mood, onSelect: (m) => setMood((was) => (was === m ? null : m)) }}
      hint={`${feedbackAdds(screen, "web", WEB_VERSION)} Don't include anyone's names or numbers. ${FEEDBACK_KEPT}`}
      error={error}
      send={{ label: "Send feedback", busy, disabled: !words.trim(), onSend: send }}
    >
      {!feedbackPictureAllowed(screen) ? null : picture ? (
        <div className="c-stack">
          <img src={`data:image/jpeg;base64,${picture}`} alt="The picture you chose to send" style={{ maxWidth: "100%", maxHeight: "40vh", alignSelf: "flex-start" }} />
          <Button size="sm" variant="ghost" onClick={() => setPicture(null)}>Remove the picture</Button>
        </div>
      ) : (
        <>
          <input ref={file} type="file" accept="image/*" hidden aria-label="Picture of the screen" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
          <Button size="sm" variant="ghost" onClick={() => file.current?.click()}>Add a picture of the screen</Button>
          <Text variant="caption" color="muted" as="p">{FEEDBACK_PICTURE_HINT}</Text>
          {unread ? <Notice tone="error">{"That picture couldn't be read. Try another, or send without it."}</Notice> : null}
        </>
      )}
    </ReportFields>
  );
}
