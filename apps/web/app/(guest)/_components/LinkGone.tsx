"use client";

import { Button, Illustration, Text } from "@tonightly/ui-web";
import { Shell } from "./Shell";

/** A link that has ended, been switched off, or never existed: all look the same (no hints). */
export function LinkGone({ reason, what = "plan", onMember }: { reason: "expired" | "unavailable" | "not-open"; what?: "plan" | "party"; onMember?: () => void }) {
  return (
    <Shell>
      <section className="g-card g-gone" role={reason === "unavailable" ? "alert" : "status"}>
        <Illustration kind="dinner" variant={1} className="g-gone-art" />
        {reason === "not-open" ? (
          <>
            <Text variant="title-2" as="h1">Party invites aren&apos;t open yet</Text>
            <Text as="p" color="text-2" className="g-gap-xs">We&apos;re still building this part. Ask the host to message you the details for now.</Text>
          </>
        ) : reason === "expired" ? (
          <>
            <Text variant="title-2" as="h1">This link has expired</Text>
            <Text as="p" color="text-2" className="g-gap-xs">
              Links stop working when the {what} ends, or when the {what === "plan" ? "organiser" : "host"} switches them off. Ask
              them for a new one.
            </Text>
            {onMember ? (
              <div className="g-gap-md"><Button variant="secondary" onClick={onMember}>I&apos;m already in this {what}</Button></div>
            ) : null}
          </>
        ) : (
          <>
            <Text variant="title-2" as="h1">We can&apos;t open this right now</Text>
            <Text as="p" color="text-2" className="g-gap-xs">That didn&apos;t work on our side. Try again in a moment.</Text>
            <div className="g-gap-md"><Button variant="secondary" onClick={() => window.location.reload()}>Try again</Button></div>
          </>
        )}
      </section>
    </Shell>
  );
}
