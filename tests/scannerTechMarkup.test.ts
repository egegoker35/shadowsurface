import test from 'node:test';
import assert from 'node:assert/strict';
import { bodyPatternMatches, isWeakBodyPattern, structuralMarkup, weakBodyRegex } from '../lib/scanner/techMarkup';

/**
 * A page that talks about a product is not running it.
 *
 * These cases come from a live scan of shadowsurface.app: the Next.js marketing homepage
 * names Jenkins in an SVG illustration and contains "trace"/"tracking" dozens of times, and
 * the engine fingerprinted Jenkins and Trac on it.
 */
const marketing = `<!DOCTYPE html><html lang="en"><head><title>ShadowSurface — External exposure report</title>
<script>self.__next_f.push([1,"Jenkins trac gitea redmine"])</script>
<style>.tracking-tight{letter-spacing:-.02em}</style></head>
<body><svg><text>Jenkins</text></svg>
<p>We trace every exposed asset and keep tracking it.</p>
<div class="tracking-tight">Continuous tracking without agents</div>
</body></html>`;

test('prose and illustrations do not fingerprint a product', () => {
  const markup = structuralMarkup(marketing);
  for (const re of [/Jenkins/i, /trac/i, /gitea/i, /redmine/i, /youTrack/i]) {
    assert.equal(isWeakBodyPattern(re), true, `${re} should be a weak pattern`);
    assert.equal(bodyPatternMatches(re, marketing, markup), false, `${re} matched prose`);
  }
});

test('a real deployment still matches through its title or asset paths', () => {
  const jenkins = '<html><head><title>Dashboard [Jenkins]</title></head><body><a href="/jenkins/">open</a></body></html>';
  assert.equal(bodyPatternMatches(/Jenkins/i, jenkins, structuralMarkup(jenkins)), true);

  const trac = '<html><head><title>Timeline – Trac</title></head><body><div id="trac">…</div></body></html>';
  assert.equal(bodyPatternMatches(/trac/i, trac, structuralMarkup(trac)), true);

  const gitea = '<html><head><title>Sign In</title></head><body><link rel="stylesheet" href="/assets/gitea.css"></body></html>';
  assert.equal(bodyPatternMatches(/gitea/i, gitea, structuralMarkup(gitea)), true);
});

test('weak patterns are word-bounded', () => {
  assert.equal(weakBodyRegex(/trac/i).test('tracking-tight trace tractor'), false);
  assert.equal(weakBodyRegex(/trac/i).test('Timeline – Trac'), true);
});

test('structured signatures still match raw bodies, including inline JSON', () => {
  assert.equal(isWeakBodyPattern(/__NEXT_DATA__/), false);
  const nextPage = '<html><body><script id="__NEXT_DATA__" type="application/json">{"props":{}}</script></body></html>';
  assert.equal(bodyPatternMatches(/__NEXT_DATA__/, nextPage, structuralMarkup(nextPage)), true);
});
