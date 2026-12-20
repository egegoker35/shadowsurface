/**
 * When is a `running` scan actually dead?
 *
 * A scan runs inside the web process (see startScanExecution), so a deploy or a restart that
 * replaces the instance leaves the scan row in `running` with nobody left to finish it. The
 * engine's own timeout is 30 minutes, so a row still `running` after 35 cannot be legitimate —
 * the timer would already have rejected it. Kept free of database imports so the arithmetic is
 * testable on its own.
 */
export const STALE_SCAN_AFTER_MS = 35 * 60 * 1000;

/** Rows created before this instant are stale if they are still `running`. */
export function staleScanCutoff(now: number = Date.now()): Date {
  return new Date(now - STALE_SCAN_AFTER_MS);
}
