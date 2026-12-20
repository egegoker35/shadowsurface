import test from 'node:test';
import assert from 'node:assert/strict';
import { applyLegacyTls } from '../lib/scanner/tlsProbe';

/**
 * A TLS 1.3 handshake says nothing about whether TLS 1.0/1.1 are also accepted. These tests pin
 * the bookkeeping the grader reads once an explicit legacy probe has completed a handshake.
 */

test('accepted legacy protocols are recorded and downgrade the asset', () => {
  const info = { tls10: false, tls11: false, weakProtocols: [] as string[], beastPoodle: false };
  applyLegacyTls(info, { tls10: true, tls11: true });
  assert.equal(info.tls10, true);
  assert.equal(info.tls11, true);
  assert.deepEqual(info.weakProtocols, ['TLS 1.0', 'TLS 1.1']);
  assert.equal(info.beastPoodle, true);
});

test('a server that refuses both stays untouched', () => {
  const info = { tls10: false, tls11: false, weakProtocols: [] as string[], beastPoodle: false };
  applyLegacyTls(info, { tls10: false, tls11: false });
  assert.equal(info.tls10, false);
  assert.equal(info.tls11, false);
  assert.deepEqual(info.weakProtocols, []);
  assert.equal(info.beastPoodle, false);
});

test('accepting only TLS 1.1 records just that version', () => {
  const info = { weakProtocols: undefined as string[] | undefined };
  applyLegacyTls(info, { tls10: false, tls11: true });
  assert.deepEqual(info.weakProtocols, ['TLS 1.1']);
});

test('re-running the probe does not duplicate protocol names', () => {
  const info = { weakProtocols: ['TLS 1.1'] as string[] };
  applyLegacyTls(info, { tls10: true, tls11: true });
  assert.deepEqual(info.weakProtocols, ['TLS 1.1', 'TLS 1.0']);
});
