import { useMemo } from "react";
import { API_URL } from "@/src/shell/config";
import { useShell } from "@/src/shell/Shell";
import { makeB17Client, type B17Client } from "./caller";

export { isNotServed, makeB17Client, type B17Client } from "./caller";

export function useB17(): B17Client {
  const { session, deviceId } = useShell();
  return useMemo(() => makeB17Client(session, deviceId, API_URL), [session, deviceId]);
}
