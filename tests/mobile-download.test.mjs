import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';

const root = new URL('../', import.meta.url);
const read = (path) => fs.readFileSync(new URL(path, root), 'utf8');
const file = 'BMA-Mobile-0.12.8-43-Website.apk';
const digest = 'b1ea022ed044a115303f369cb0c3e3c97fd0b660fddd9867bccc12d040b13ed2';

test('published download metadata matches exact APK and static limit', () => {
  const bytes = fs.readFileSync(new URL('public/downloads/' + file, root));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest);
  assert.equal(bytes.length, 7825028);
  assert.ok(bytes.length < 25 * 1024 * 1024);
  assert.ok(read('app/download/page.tsx').includes('/downloads/' + file));
  assert.ok(read('app/download/page.tsx').includes(digest));
  assert.ok(read('public/_headers').includes('application/vnd.android.package-archive'));
  assert.ok(read('public/_headers').includes('attachment; filename="' + file + '"'));
  assert.ok(read('next.config.ts').includes('source: "/download"'));
  assert.ok(read('components/Footer.tsx').includes('href="/download"'));
  assert.ok(Number(read('public/sw.js').match(/CACHE_VERSION = 'v(\d+)'/)?.[1]) >= 10);
});

test('download navigation and APK bypass service worker cache', () => {
  const events = {};
  const context = vm.createContext({
    self: { location: { origin: 'https://bma.or.id' }, addEventListener: (name, fn) => { events[name] = fn; } },
    URL, console,
  });
  vm.runInContext(read('public/sw.js'), context);
  for (const path of ['/download', '/download/', '/downloads', '/downloads/' + file, '/payment', '/api/mitra']) {
    let intercepted = false;
    events.fetch({
      request: { method: 'GET', url: 'https://bma.or.id' + path, mode: 'navigate', destination: 'document' },
      respondWith: () => { intercepted = true; },
    });
    assert.equal(intercepted, false, path);
  }
});

test('download guide uses short practical steps and keeps technical details optional', () => {
  const page = read('app/download/page.tsx');
  for (const phrase of ['Unduh aplikasi.', 'Buka hasil unduhan.', 'Pasang aplikasi.', 'Buka BMA Mobile.', 'Tidak bisa memasang aplikasi?', 'jangan hapus aplikasi atau datanya', 'jangan abaikan peringatan atau matikan Google Play Protect']) {
    assert.ok(page.includes(phrase), phrase);
  }
  assert.ok(page.includes('href="/bantuan#hubungi"'));
  assert.match(page, /<details className=[^>]+>\s*<summary[^>]+>Informasi teknis \(opsional\)<\/summary>/);
  assert.ok(page.indexOf(digest) < page.indexOf('export default function'));
  assert.ok(page.indexOf('{apk.sha256}') > page.indexOf('<details'));
  assert.ok(!/<details[^>]*\sopen(?:\s|=|>)/.test(page));
});

test('download page has its own social preview and no generic homepage image', () => {
  const page = read('app/download/page.tsx');
  const img = fs.readFileSync(new URL('public/images/og-bma-mobile-v1.jpg', root));
  assert.ok(img.length < 300 * 1024);
  assert.deepEqual([...img.subarray(0, 2)], [0xff, 0xd8]);
  assert.ok(page.includes('https://www.bma.or.id/download'));
  assert.ok(page.includes('https://www.bma.or.id/images/og-bma-mobile-v1.jpg'));
  assert.ok(page.includes('Unduh Aplikasi BMA Mobile'));
  assert.ok(page.includes('openGraph:'));
  assert.ok(page.includes('twitter:'));
  assert.ok(page.includes("other: { 'og:image': shareImage, 'og:image:secure_url': shareImage }"));
  assert.ok(!page.includes('og-home.jpg'));
});
