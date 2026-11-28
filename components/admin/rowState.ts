'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Per-row action state.
 *
 * Every table action reports back on its own row: `busy` disables just that control,
 * `error` is rendered inside the row, and `saved` clears itself after a moment. Keeping
 * this in one hook means the console never needs a page-level banner or a browser dialog.
 */
export type RowState = {
  busy?: string;
  error?: string;
  saved?: string;
  /** One-time password returned by a reset/approval, shown only in that row. */
  temp?: string;
};

export function useRowState() {
  const [state, setState] = useState<Record<string, RowState>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout> | null>>({});

  useEffect(() => {
    const map = timers.current;
    return () => {
      Object.values(map).forEach((t) => {
        if (t) clearTimeout(t);
      });
    };
  }, []);

  const patch = useCallback((id: string, next: Partial<RowState>) => {
    setState((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), ...next } }));
  }, []);

  const flash = useCallback(
    (id: string, message: string) => {
      patch(id, { saved: message, error: undefined });
      if (timers.current[id]) clearTimeout(timers.current[id]!);
      timers.current[id] = setTimeout(() => {
        setState((prev) => {
          const current = prev[id];
          if (!current || current.saved !== message) return prev;
          const next = { ...current };
          delete next.saved;
          return { ...prev, [id]: next };
        });
      }, 3200);
    },
    [patch]
  );

  const run = useCallback(
    async (id: string, key: string, task: () => Promise<string | void>, after?: () => void) => {
      patch(id, { busy: key, error: undefined, saved: undefined });
      try {
        const message = await task();
        patch(id, { busy: undefined });
        if (message) flash(id, message);
        after?.();
      } catch (error: any) {
        patch(id, { busy: undefined, error: error?.message || 'The action failed.' });
      }
    },
    [patch, flash]
  );

  return { state, patch, flash, run };
}

/** Admin API call that turns a non-2xx response into a message the row can display. */
export async function adminFetch(url: string, init: RequestInit, token: string | null) {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new Error('Could not reach the admin API. Check the connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = data?.error || data?.reason;
    throw new Error(reason || `Request failed (${res.status})`);
  }
  return data;
}
