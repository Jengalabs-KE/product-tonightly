// pt5: the testers' feedback button, over every screen, and its form. Only someone signed in with a
// tester's invite code has it. The form is the one "Report a problem" uses, and what is added by
// itself (screen and app version) is shown before sending.
import {
  FEEDBACK_KEPT, FEEDBACK_MOODS, FEEDBACK_NOTE_MAX, FEEDBACK_PICTURE_HINT, FEEDBACK_QUESTION, FEEDBACK_SENT,
  feedbackAdds, feedbackPictureAllowed, type FeedbackMood, type FeedbackScreen,
} from "@tonightly/contracts";
import { usePathname } from "expo-router";
import { useState } from "react";
import { Image, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { messageFor } from "@/src/shell/api";
import { APP_VERSION, PLATFORM } from "@/src/shell/config";
import { TAB_BAR_HEIGHT, TAB_BAR_MIN_GAP } from "@/src/shell/frame";
import { useApi, useSession } from "@/src/shell/Shell";
import { Button, Notice, Sheet, Text, space } from "@/src/ui";
import { brandWords } from "../explore/hub/words";
import { ReportFields } from "../place/ReportFields";
import { feedbackScreen } from "./screen";

export function FeedbackButton() {
  const session = useSession();
  return session.status === "signedIn" && session.user.tester ? <ForTesters /> : null;
}

function ForTesters() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  // The screen is the one the form was opened on.
  const [screen, setScreen] = useState<FeedbackScreen | null>(null);
  const [opened, setOpened] = useState(0);
  const here = feedbackScreen(path);
  // Sign-up is not a main screen.
  if (here === "sign_in") return null;
  return (
    <>
      {/* On the left, above where the tab bar sits and a page's bottom button. */}
      <View pointerEvents="box-none" style={{ position: "absolute", left: space[3], bottom: Math.max(insets.bottom, TAB_BAR_MIN_GAP) + TAB_BAR_HEIGHT + space[3] }}>
        <Button kind="tinted" size="sm" testID="feedback-open" onPress={() => { setOpened((n) => n + 1); setScreen(here); }}>Feedback</Button>
      </View>
      <Sheet open={screen !== null} title="Feedback" onClose={() => setScreen(null)}>
        {screen ? <FeedbackForm key={opened} screen={screen} onClose={() => setScreen(null)} /> : null}
      </Sheet>
    </>
  );
}

/** Mounted only while the sheet is open, so it starts clean each time. */
function FeedbackForm({ screen, onClose }: { screen: FeedbackScreen; onClose: () => void }) {
  const api = useApi();
  const [words, setWords] = useState("");
  const [mood, setMood] = useState<FeedbackMood | null>(null);
  const [picture, setPicture] = useState<string | null>(null);
  const [unread, setUnread] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = async () => {
    const { pickPicture } = await import("./picture");
    const got = await pickPicture();
    setUnread(got === "unreadable");
    if (got && got !== "unreadable") setPicture(got);
  };
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.call("sendFeedback", {
        body: { screen, platform: PLATFORM, version: APP_VERSION, words: words.trim(), ...(mood ? { mood } : {}), ...(picture ? { picture } : {}) },
      });
      setDone(true);
    } catch (e) {
      setError(brandWords(messageFor(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space[3], padding: space.gutter }}>
      {done ? (
        <>
          <Notice tone="success" icon="check-circle">{FEEDBACK_SENT}</Notice>
          <Button kind="tinted" full onPress={onClose}>Close</Button>
        </>
      ) : (
        <ReportFields
          wordsFirst
          note={{ label: FEEDBACK_QUESTION, value: words, onChange: setWords, max: FEEDBACK_NOTE_MAX, testID: "feedback-words" }}
          // A second tap takes the mood off again: it is optional.
          choices={{ label: "Mood (optional)", options: FEEDBACK_MOODS, selected: mood, onSelect: (m) => setMood((was) => (was === m ? null : m)) }}
          hint={`${feedbackAdds(screen, PLATFORM, APP_VERSION)} Don't include anyone's names or numbers. ${FEEDBACK_KEPT}`}
          error={error}
          send={{ label: "Send feedback", busy, disabled: !words.trim(), onSend: () => void send(), testID: "feedback-send" }}
        >
          {!feedbackPictureAllowed(screen) ? null : picture ? (
            <View style={{ gap: space[2], alignItems: "flex-start" }}>
              <Image source={{ uri: `data:image/jpeg;base64,${picture}` }} accessibilityLabel="The picture you chose to send" resizeMode="contain" style={{ width: 160, height: 280 }} />
              <Button kind="plain" size="sm" onPress={() => setPicture(null)}>Remove the picture</Button>
            </View>
          ) : (
            <View style={{ gap: space[1] }}>
              <Button kind="plain" size="sm" testID="feedback-picture" onPress={() => void choose()}>Add a picture of the screen</Button>
              <Text variant="footnote" color="text-muted">{FEEDBACK_PICTURE_HINT}</Text>
              {unread ? <Notice tone="error" icon="warning-circle">{"That picture couldn't be read. Try another, or send without it."}</Notice> : null}
            </View>
          )}
        </ReportFields>
      )}
    </View>
  );
}
