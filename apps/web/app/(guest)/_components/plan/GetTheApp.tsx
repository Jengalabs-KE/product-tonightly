"use client";

import { useEffect, useState } from "react";
import { Button, Icon, Text } from "@tonightly/ui-web";
import { markPromptSeen, promptSeen } from "../../_lib/prompt";

function safeStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** W4: one "get the app" prompt, shown once, after the Plan locks. */
export function GetTheApp({ planId }: { planId: string }) {
  // Only ever rendered in the browser (the plan home loads after sign-in), so storage is readable here.
  const [show, setShow] = useState(() => !promptSeen(planId, safeStore()));

  useEffect(() => {
    if (show) markPromptSeen(planId, safeStore());
  }, [planId, show]);

  if (!show) return null;
  const href = process.env.NEXT_PUBLIC_GET_APP_URL || "/";
  return (
    <aside className="g-card g-app" aria-labelledby="g-app-title">
      <span className="g-app-icon" aria-hidden><Icon name="device-mobile" size={24} weight="fill" /></span>
      <div className="tn-grow">
        <Text variant="title-3" as="h2" id="g-app-title">Next time, plan it yourself</Text>
        <Text variant="caption" color="text-2" as="p" className="g-gap-xs">
          Get the Tonightly app with the same number. This plan and your votes come with you.
        </Text>
        <div className="g-row g-gap-sm">
          <a className="tn-btn tn-btn-sm" href={href}>Get the app</a>
          <Button size="sm" variant="ghost" onClick={() => setShow(false)}>Not now</Button>
        </div>
      </div>
    </aside>
  );
}
