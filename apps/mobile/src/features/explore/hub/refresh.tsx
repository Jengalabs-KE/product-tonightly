/**
 * Pull to refresh for the hub screens. One provider per screen; every `useAsync` under it loads again
 * in place when the person pulls (the old list stays on screen until the new one arrives), and the
 * spinner stops when the last of them has answered.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { RefreshControl } from "react-native";

export interface RefreshApi {
  /** Goes up on every pull. A loader that sees it change loads again, keeping what it shows. */
  epoch: number;
  refreshing: boolean;
  refresh: () => void;
  /** A loader tells the provider when it starts and stops loading for a pull. */
  begin: () => void;
  end: () => void;
}

export const RefreshContext = createContext<RefreshApi | null>(null);

export function RefreshProvider({ children }: { children: ReactNode }) {
  const [epoch, setEpoch] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pending = useRef(0);
  const begin = useCallback(() => void (pending.current += 1), []);
  const end = useCallback(() => {
    pending.current = Math.max(0, pending.current - 1);
    if (pending.current === 0) setRefreshing(false);
  }, []);
  const refresh = useCallback(() => {
    setRefreshing(true);
    setEpoch((e) => e + 1);
  }, []);
  // Children's effects run first, so by now every loader that is going to load has called begin().
  useEffect(() => {
    if (epoch > 0 && pending.current === 0) setRefreshing(false);
  }, [epoch]);
  const value = useMemo(() => ({ epoch, refreshing, refresh, begin, end }), [epoch, refreshing, refresh, begin, end]);
  return <RefreshContext.Provider value={value}>{children}</RefreshContext.Provider>;
}

export function useRefresh(): RefreshApi | null {
  return useContext(RefreshContext);
}

/** The `refreshControl` prop for a ScrollView or FlatList; nothing outside a provider. */
export function usePullRefresh(): ReactElement | undefined {
  const r = useRefresh();
  if (!r) return undefined;
  return <RefreshControl testID="pull-refresh" refreshing={r.refreshing} onRefresh={r.refresh} />;
}
