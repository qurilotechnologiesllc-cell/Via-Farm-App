import { useFocusEffect } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

type Refetch = () => Promise<unknown>;

export const ScreenRefreshContext = createContext<((refetch: Refetch) => () => void) | null>(null);

export function useRefreshSection(refetch: Refetch) {
  const register = useContext(ScreenRefreshContext);
  const latest = useRef(refetch);

  useEffect(() => {
    latest.current = refetch;
  }, [refetch]);

  useEffect(() => register?.(() => latest.current()), [register]);
}

export function useScreenRefresh() {
  const callbacks = useRef(new Set<Refetch>());
  const inFlight = useRef<Promise<void> | null>(null);
  const hasFocused = useRef(false);
  const [refreshing, setRefreshing] = useState(false);

  const register = useCallback((refetch: Refetch) => {
    callbacks.current.add(refetch);
    return () => {
      callbacks.current.delete(refetch);
    };
  }, []);

  const refresh = useCallback(() => {
    if (!inFlight.current) {
      const requests = Array.from(callbacks.current, (refetch) =>
        Promise.resolve().then(refetch),
      );
      inFlight.current = Promise.allSettled(requests).then(() => {
        inFlight.current = null;
      });
    }
    return inFlight.current;
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  useFocusEffect(useCallback(() => {
    if (hasFocused.current) void refresh();
    hasFocused.current = true;

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => subscription.remove();
  }, [refresh]));

  return { register, refreshing, onRefresh };
}
