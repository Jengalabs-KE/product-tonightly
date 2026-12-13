"use client";
// The signed-in Takes calls, with the session's own token (the provider keeps it fresh).
import { useMemo } from "react";
import { API_URL } from "@/src/consumer/lib/config";
import { deviceId, useSession } from "@/src/consumer/session/SessionProvider";
import { takesCalls } from "../_lib/feed";

export function useTakesCalls() {
  const { getToken, state } = useSession();
  const signedIn = state.status === "signed-in";
  const calls = useMemo(() => takesCalls(API_URL, getToken, typeof window === "undefined" ? "server" : deviceId()), [getToken]);
  return { calls, signedIn, loading: state.status === "loading" };
}
