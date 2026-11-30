"use client";

import { useEffect, useState } from "react";
import { Button, Icon, Text } from "@tonightly/ui-web";

const KEY = "tn.guest.app-prompt.v1";

/** Has the prompt been shown for this Plan? Remembers up to 50 Plans. */
export function promptSeen(planId: string, store: Pick<Storage, "getItem"> | null): boolean {
  try {
    const list = JSON.parse(store?.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(list) && list.includes(planId);
  } catch {
    return false;
  }
}

export function markPromptSeen(planId: string, store: Pick<Storage, "getItem" | "setItem"> | null): void {
  try {
    const raw = JSON.parse(store?.getItem(KEY) ?? "[]") as unknown;
    const list = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
    if (!list.includes(planId)) store?.setItem(KEY, JSON.stringify([...list, planId].slice(-50)));
  } catch {
    // Storage blocked: the prompt may show again next time. That is the safe side.
  }
}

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
