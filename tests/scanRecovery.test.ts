import test from 'node:test';
import assert from 'node:assert/strict';
import { STALE_SCAN_AFTER_MS, staleScanCutoff } from '../lib/scanRecoveryPolicy';

test('a scan is only stale after the engine timeout plus a margin', () => {
  const now = Date.UTC(2026, 11, 20, 12, 0, 0);
  const cutoff = staleScanCutoff(now);
  assert.equal(now - cutoff.getTime(), STALE_SCAN_AFTER_MS);
  assert.ok(STALE_SCAN_AFTER_MS > 30 * 60 * 1000, 'must exceed the 30-minute engine timeout');
});

test('the cutoff moves with the clock so fresh scans are never swept', () => {
  const a = staleScanCutoff(1_000_000_000_000);
  const b = staleScanCutoff(1_000_000_000_000 + 60_000);
  assert.equal(b.getTime() - a.getTime(), 60_000);
});

test('a scan created now is well after the cutoff', () => {
  const now = Date.UTC(2026, 11, 20, 12, 0, 0);
  const justStarted = new Date(now);
  assert.ok(justStarted.getTime() > staleScanCutoff(now).getTime());
});
