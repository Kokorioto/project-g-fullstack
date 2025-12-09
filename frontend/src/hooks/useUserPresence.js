import { useCallback, useEffect, useState } from "react";
import { getUserPresence } from "../services/api";

const DEFAULT_INTERVAL_MS = 45_000; // polling liviano cada 30-60s sin websockets

export default function useUserPresence(
  userId,
  { intervalMs = DEFAULT_INTERVAL_MS, enabled = true, initialPresence = null } = {}
) {
  const [isLoading, setIsLoading] = useState(Boolean(userId) && enabled);
  const [isOnline, setIsOnline] = useState(Boolean(initialPresence?.isOnline));
  const [lastSeenAt, setLastSeenAt] = useState(initialPresence?.lastSeenAt || initialPresence?.last_seen_at || null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!initialPresence) return;
    setIsOnline(Boolean(initialPresence.isOnline));
    setLastSeenAt(initialPresence.lastSeenAt || initialPresence.last_seen_at || null);
  }, [initialPresence]);

  const fetchPresence = useCallback(async () => {
    if (!userId || !enabled) {
      setIsLoading(false);
      return;
    }
    try {
      const { data } = await getUserPresence(userId);
      setIsOnline(Boolean(data?.isOnline));
      setLastSeenAt(data?.lastSeenAt || data?.last_seen_at || null);
      setError(null);
    } catch (err) {
      setError(err?.response?.data?.message || "No pudimos obtener el estado");
    } finally {
      setIsLoading(false);
    }
  }, [userId, enabled]);

  useEffect(() => {
    let timer = null;
    let cancelled = false;
    const tick = async () => {
      await fetchPresence();
      if (cancelled || !userId || !enabled) return;
      timer = setTimeout(tick, intervalMs);
    };
    if (userId && enabled) {
      setIsLoading(true);
      tick();
    } else {
      setIsLoading(false);
    }
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [userId, intervalMs, enabled, fetchPresence]);

  return { isLoading, isOnline, lastSeenAt, error, refresh: fetchPresence };
}
