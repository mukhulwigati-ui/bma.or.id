import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

const root = resolve(import.meta.dirname, '..');
const read = (file) => readFileSync(resolve(root, file), 'utf8');
const TRACKING = /G-FG813S8GLF|googletagmanager\.com|google-analytics\.com|analytics\.google\.com|googleanalytics|\bgtag\s*\(|\bGTM-[A-Z0-9]+\b|\bdataLayer\b/i;
function scan(dir) {
  return readdirSync(resolve(root, dir), { withFileTypes: true }).flatMap((f) => {
    const path = dir + '/' + f.name;
    return f.isDirectory() ? scan(path) : /\.(?:[cm]?[jt]sx?|json|html|css)$/i.test(f.name) ? [path] : [];
  });
}

test('BMA web runtime contains no GA/Gtag script, identifier, or transport host', () => {
  for (const file of [...['app', 'components', 'lib', 'public'].flatMap(scan), 'next.config.ts', 'middleware.ts', 'open-next.config.ts', 'package.json']) {
    assert.doesNotMatch(read(file), TRACKING, file);
  }
});

test('Google verification, SEO and operational referral attribution remain present', () => {
  const layout = read('app/layout.tsx');
  assert.match(layout, /<ReferralTracker\s*\/>/);
  assert.match(layout, /metadataBase:/);
  assert.match(layout, /openGraph:/);
  assert.match(layout, /robots:/);
  assert.ok(existsSync(resolve(root, 'app/api/views/route.ts')));
  assert.ok(existsSync(resolve(root, 'public/google1220f39210712cc8.html')));
  assert.ok(existsSync(resolve(root, 'public/googlef99977982c88963c.html')));
});

test('BMA privacy disclosure distinguishes removed tags from operational counts', () => {
  const privacy = read('app/kebijakan-privasi/page.tsx');
  assert.match(privacy, /BMA tidak memuat tag Google Analytics/);
  assert.match(privacy, /tautan rujukan secara operasional/);
  assert.match(privacy, /Firebase Cloud Messaging/);
  assert.ok(Number(read('public/sw.js').match(/CACHE_VERSION = 'v(\d+)'/)?.[1]) >= 8);
});
