"use client";
// pt5: the feedback button is for testers only. This is all that everyone else loads of it; the button
// and its form come down when a tester is signed in.
import { lazy, Suspense } from "react";
import { useSession } from "../session/SessionProvider";

const FeedbackButton = lazy(() => import("./FeedbackButton"));

export function FeedbackGate() {
  const { state } = useSession();
  return state.status === "signed-in" && state.me.tester ? <Suspense fallback={null}><FeedbackButton /></Suspense> : null;
}
