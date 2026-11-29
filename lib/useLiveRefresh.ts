'use client';

import { useEffect, useRef } from 'react';

/**
 * Re-reads server state when the tab becomes visible again and on a slow interval.
 *
 * The dashboard used to fetch once on mount, so a plan or role change made in the admin
 * console never reached an already-open customer tab: the sidebar kept the old plan, the
 * scan form still offered the old types, and starting a scan answered with the previous
 * plan's limits. Polling only existed while a scan was running, which is exactly when the
 * values could not change.
 */
export function useLiveRefresh(refresh: () => void, intervalMs = 60000) {
  const latest = useRef(refresh);
  latest.current = refresh;

  useEffect(() => {
    let lastRun = 0;
    const run = () => {
      const now = Date.now();
      // focus and visibilitychange usually fire together; collapse them into one fetch.
      if (now - lastRun < 1500) return;
      lastRun = now;
      latest.current();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') run();
    };

    window.addEventListener('focus', run);
    document.addEventListener('visibilitychange', onVisibility);
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') latest.current();
    }, intervalMs);

    return () => {
      window.removeEventListener('focus', run);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(id);
    };
  }, [intervalMs]);
}
