/**
 * Report a Take, a comment or a person (docs/product/06 G13, 11 screen 47). One tap on a reason,
 * an optional note, Send. The team decides; we never remove a Take only because a venue disagrees.
 */
import { Button, Chip, Notice, Sheet, space, Text, TextField } from "../me/kit";
import { useState } from "react";
import { View } from "react-native";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { useAnalytics } from "@/src/shell/Shell";
import { isNotServed, useB17 } from "../me/data/client";
import { useOnce } from "../me/data/once";
import type { ReportReason, ReportTargetType } from "../me/data/types";

type Option = { reason: ReportReason; label: string; track: "spam" | "fake" | "offensive" | "personal_info" | "wrong_place" | "safety" | "other" };

const CONTENT: Option[] = [
  { reason: "fake", label: "Fake, or paid for", track: "fake" },
  { reason: "hate", label: "Hate or bullying", track: "offensive" },
  { reason: "threat", label: "Threats", track: "offensive" },
  { reason: "sexual", label: "Sexual content", track: "offensive" },
  { reason: "personal_data", label: "Shares a phone number or private details", track: "personal_info" },
  { reason: "safety", label: "Food safety or harassment at the venue", track: "safety" },
  { reason: "spam", label: "Spam", track: "spam" },
  { reason: "off_topic", label: "Not about this place", track: "wrong_place" },
  { reason: "illegal", label: "Something illegal", track: "other" },
  { reason: "other", label: "Something else", track: "other" },
];
const PERSON: Option[] = [
  { reason: "hate", label: "Hate or bullying", track: "offensive" },
  { reason: "threat", label: "Threats", track: "offensive" },
  { reason: "sexual", label: "Sexual content", track: "offensive" },
  { reason: "fake", label: "Fake account", track: "fake" },
  { reason: "doxxing", label: "Shares other people's private details", track: "personal_info" },
  { reason: "spam", label: "Spam", track: "spam" },
  { reason: "other", label: "Something else", track: "other" },
];

const NOUN: Record<ReportTargetType, string> = { take: "Take", comment: "comment", reply: "venue reply", user: "person" };

export function ReportSheet({ open, onClose, targetType, targetId, onSent }: {
  open: boolean;
  onClose: () => void;
  targetType: ReportTargetType;
  targetId: string;
  onSent?: () => void;
}) {
  const b17 = useB17();
  const analytics = useAnalytics();
  const [pick, setPick] = useState<Option | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const once = useOnce();
  const options = targetType === "user" ? PERSON : CONTENT;

  const close = () => {
    setPick(null);
    setNote("");
    setError(null);
    setSent(false);
    onClose();
  };
  const send = () => once(async () => {
    if (!pick) return;
    setBusy(true);
    setError(null);
    try {
      await b17.call("createReport", { body: { targetType, targetId, reason: pick.reason, ...(note.trim() ? { note: note.trim() } : {}) } });
      if (targetType !== "user") analytics.track("review_reported", { reason: pick.track });
      setSent(true);
      onSent?.();
    } catch (e) {
      setError(isNotServed(e) ? "Reporting opens soon. Please try again later." : messageFor(e));
    } finally {
      setBusy(false);
    }
  });

  return (
    <Sheet open={open} title={`Report this ${NOUN[targetType]}`} onClose={close}>
      {sent ? (
        <View style={{ gap: space[3] }} testID="report-sent">
          <Notice tone="success">Thanks. Our team will look at it.</Notice>
          <Button variant="secondary" onPress={close}>Done</Button>
        </View>
      ) : (
        <View style={{ gap: space[3] }}>
          <Text variant="body" color="text-2">What's wrong? Pick one.</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }} role="radiogroup" aria-label="Reason">
            {options.map((o) => (
              <Chip key={o.reason} size="sm" selected={pick?.reason === o.reason} onPress={() => setPick(o)}>{o.label}</Chip>
            ))}
          </View>
          <TextField label="Anything else we should know? (optional)" value={note} onChangeText={setNote} maxLength={500} multiline testID="report-note" />
          {pick?.reason === "safety" ? <Notice tone="warning">If someone is in danger now, call 999 or 112 first.</Notice> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button full disabled={!pick} loading={busy} onPress={() => void send()} testID="report-send">Send report</Button>
        </View>
      )}
    </Sheet>
  );
}
